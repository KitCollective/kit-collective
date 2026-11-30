import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema, visionSuggestResponseSchema } from "@kit/api-contract";
import { createDb, pushDevice, resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { ExpoPushSender } from "../dist/notify/push/expo-push.adapter.js";
import { PUSH_SENDER } from "../dist/notify/push/push-sender.adapter.js";
import { RecordingPushSender } from "../dist/notify/push/recording-push.adapter.js";
import { StubGroupingVisionAdapter } from "../dist/vision/test-vision.adapters.js";
import { VISION_ADAPTER } from "../dist/vision/vision.adapter.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const PHOTO_A = "11111111-1111-1111-1111-111111111111";
const PHOTO_B = "22222222-2222-2222-2222-222222222222";
const NOTICE_DELAY_MS = 200;
/** Long enough for the job, the wait and the send to have happened if they were going to. */
const SETTLE_MS = NOTICE_DELAY_MS * 4;

type Payload = Record<string, string | boolean | string[] | { [field: string]: string }[]>;

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

describe("Push delivery /v1", () => {
  let app: NestFastifyApplication;
  let helperDb: ReturnType<typeof createDb>;
  const sender = new RecordingPushSender();
  let counter = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    process.env.SORTING_NOTICE_DELAY_MS = String(NOTICE_DELAY_MS);
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    helperDb = createDb(DATABASE_URL);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PUSH_SENDER)
      .useValue(sender)
      .overrideProvider(VISION_ADAPTER)
      .useValue(
        new StubGroupingVisionAdapter({
          groups: [{ photoIds: [PHOTO_A, PHOTO_B], confidence: 85 }],
        }),
      )
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  }, 60_000);

  afterAll(async () => {
    delete process.env.SORTING_NOTICE_DELAY_MS;
    await helperDb?.pool.end();
    await app?.close();
  });

  beforeEach(async () => {
    await clearAuthThrottleHits();
    sender.sent.length = 0;
  });

  async function collector() {
    counter += 1;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: `push-${counter}@test.kitcollective`, password: "password123" },
    });
    return identitySessionSchema.parse(response.json()).accessToken;
  }

  function call(
    method: "GET" | "PUT" | "PATCH" | "DELETE" | "POST",
    url: string,
    token: string,
    payload?: Payload,
  ) {
    return app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  }

  const turnPush = (token: string, on: boolean) =>
    call("PATCH", "/v1/identity/prefs", token, { pushEnabled: on });

  const register = (token: string, device: string) =>
    call("PUT", "/v1/notify/push-devices", token, { token: device, platform: "ios" });

  const unregister = (token: string, device: string) =>
    call("DELETE", "/v1/notify/push-devices", token, { token: device });

  async function reachableCollector() {
    const token = await collector();
    const device = `ExponentPushToken[device-${counter}]`;
    expect((await turnPush(token, true)).statusCode).toBe(200);
    expect((await register(token, device)).statusCode).toBe(204);
    return { token, device };
  }

  async function sort(token: string, sessionId: string) {
    const response = await call("POST", "/v1/collection/vision/grouping/suggest", token, {
      sessionId,
      photos: [PHOTO_A, PHOTO_B].map((photoId) => ({ photoId, contentBase64: "/9j/4AAQ" })),
    });
    expect(response.statusCode).toBe(202);
    return visionSuggestResponseSchema.parse(response.json()).jobId;
  }

  it("sends one push for a sorting no app has read, to the registered device", async () => {
    const { token, device } = await reachableCollector();
    const sessionId = "a0000000-0000-4000-8000-000000000001";

    await sort(token, sessionId);
    await settle();
    await sort(token, sessionId);
    await settle();

    expect(sender.sent).toEqual([
      {
        to: device,
        title: "Bunkerne er klar",
        body: "Dine fotos er sorteret. Se dem igennem.",
        data: { type: "sorting-done", sessionId },
      },
    ]);
  });

  it("sends nothing when the app fetched the result", async () => {
    const { token } = await reachableCollector();
    const jobId = await sort(token, "a0000000-0000-4000-8000-000000000002");
    await expect
      .poll(async () => (await call("GET", `/v1/collection/vision/jobs/${jobId}`, token)).json())
      .toMatchObject({ status: "ready" });
    await settle();

    expect(sender.sent).toEqual([]);
  });

  it("sends nothing to a Collector who has push off", async () => {
    const { token } = await reachableCollector();
    await turnPush(token, false);

    await sort(token, "a0000000-0000-4000-8000-000000000003");
    await settle();

    expect(sender.sent).toEqual([]);
  });

  it("sends nothing after the device is unregistered", async () => {
    const { token, device } = await reachableCollector();
    expect((await unregister(token, device)).statusCode).toBe(204);

    await sort(token, "a0000000-0000-4000-8000-000000000004");
    await settle();

    expect(sender.sent).toEqual([]);
  });

  it("moves a device to the Collector who signed in on it last", async () => {
    const first = await reachableCollector();
    const second = await reachableCollector();
    await register(second.token, first.device);

    await sort(first.token, "a0000000-0000-4000-8000-000000000005");
    await settle();
    expect(sender.sent).toEqual([]);

    // The earlier holder cannot drop a device that is no longer theirs.
    await unregister(first.token, first.device);
    const rows = await helperDb.db
      .select()
      .from(pushDevice)
      .where(eq(pushDevice.token, first.device));
    expect(rows).toHaveLength(1);
  });

  it("refuses a signed-out request and a malformed device", async () => {
    const unsigned = await app.inject({
      method: "PUT",
      url: "/v1/notify/push-devices",
      payload: { token: "ExponentPushToken[x]", platform: "ios" },
    });
    expect(unsigned.statusCode).toBe(401);

    const token = await collector();
    expect((await register(token, "not-a-token")).statusCode).toBe(400);
  });

  it("reports the tokens Expo says are gone, without a real request", async () => {
    const requests: unknown[] = [];
    const expo = new ExpoPushSender(undefined, async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }],
        }),
      );
    });
    const message = {
      title: "t",
      body: "b",
      data: { type: "sorting-done" as const, sessionId: "a0000000-0000-4000-8000-000000000006" },
    };

    const result = await expo.send([
      { to: "ExponentPushToken[kept]", ...message },
      { to: "ExponentPushToken[gone]", ...message },
    ]);

    expect(result.unregistered).toEqual(["ExponentPushToken[gone]"]);
    expect(requests).toHaveLength(1);
  });
});

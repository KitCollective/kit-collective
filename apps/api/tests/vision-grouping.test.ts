import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  identitySessionSchema,
  visionJobResponseSchema,
  visionSuggestResponseSchema,
} from "@kit/api-contract";
import { resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { StubGroupingVisionAdapter } from "../dist/vision/test-vision.adapters.js";
import { VISION_ADAPTER } from "../dist/vision/vision.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const PHOTO_A = "11111111-1111-1111-1111-111111111111";
const PHOTO_B = "22222222-2222-2222-2222-222222222222";
const PHOTO_C = "33333333-3333-3333-3333-333333333333";

const PHOTO_D = "44444444-4444-4444-4444-444444444444";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

async function registerSession(app: NestFastifyApplication, email: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/identity/register",
    payload: {
      email,
      password: "password123",
    },
  });

  return identitySessionSchema.parse(JSON.parse(response.body));
}

async function waitForJob(app: NestFastifyApplication, token: string, jobId: string) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/collection/vision/jobs/${jobId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    const job = visionJobResponseSchema.parse(response.json());
    if (job.status !== "pending") {
      return job;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  throw new Error("Vision job did not finish");
}

describe("vision grouping API", () => {
  let app: NestFastifyApplication;
  let token: string;
  let groups: Array<{ photoIds: string[]; confidence: number }>;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    delete process.env.R2_ENDPOINT;

    groups = [
      { photoIds: [PHOTO_A, PHOTO_B], confidence: 85 },
      { photoIds: [PHOTO_C], confidence: 80 },
    ];
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(VISION_ADAPTER)
      .useValue(
        new StubGroupingVisionAdapter({
          get groups() {
            return groups;
          },
        }),
      )
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const session = await registerSession(app, "vision-grouping@test.kitcollective");
    token = session.accessToken;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it("returns grouping job document with photoId groups", async () => {
    const suggest = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/grouping/suggest",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        photos: [
          { photoId: PHOTO_A, contentBase64: JPEG_BASE64 },
          { photoId: PHOTO_B, contentBase64: JPEG_BASE64 },
          { photoId: PHOTO_C, contentBase64: JPEG_BASE64 },
        ],
      },
    });

    expect(suggest.statusCode).toBe(202);
    const { jobId } = visionSuggestResponseSchema.parse(suggest.json());

    const job = await waitForJob(app, token, jobId);
    expect(job.kind).toBe("grouping");
    expect(job.grouping?.groups).toHaveLength(2);
    expect(job.grouping?.groups[0]?.photoIds).toEqual([PHOTO_A, PHOTO_B]);
    expect(job.preselect).toBe(true);
  });

  it("takes the photos in batches and is ready once the job is finished", async () => {
    groups = [
      { photoIds: [PHOTO_A, PHOTO_B], confidence: 85 },
      { photoIds: [PHOTO_C], confidence: 80 },
    ];
    const auth = { authorization: `Bearer ${token}` };
    const opened = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/grouping/jobs",
      headers: auth,
      payload: {},
    });
    expect(opened.statusCode).toBe(202);
    const { jobId } = visionSuggestResponseSchema.parse(opened.json());

    const first = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/photos`,
      headers: auth,
      payload: {
        photos: [PHOTO_A, PHOTO_B].map((photoId) => ({ photoId, contentBase64: JPEG_BASE64 })),
      },
    });
    expect(first.statusCode).toBe(202);
    expect(first.json()).toEqual({ uploaded: 2 });
    const second = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/photos`,
      headers: auth,
      payload: { photos: [{ photoId: PHOTO_C, contentBase64: JPEG_BASE64 }] },
    });
    expect(second.json()).toEqual({ uploaded: 3 });

    const finished = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/finish`,
      headers: auth,
      payload: {},
    });
    expect(finished.statusCode).toBe(202);

    const job = await waitForJob(app, token, jobId);
    expect(job.status).toBe("ready");
    expect(job.grouping?.groups.map((group) => group.photoIds)).toEqual([
      [PHOTO_A, PHOTO_B],
      [PHOTO_C],
    ]);

    const late = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/photos`,
      headers: auth,
      payload: { photos: [{ photoId: PHOTO_D, contentBase64: JPEG_BASE64 }] },
    });
    expect(late.statusCode).toBe(409);
  });

  it("refuses a batch larger than five photos, and a job of another collector", async () => {
    const auth = { authorization: `Bearer ${token}` };
    const { jobId } = visionSuggestResponseSchema.parse(
      (
        await app.inject({
          method: "POST",
          url: "/v1/collection/vision/grouping/jobs",
          headers: auth,
          payload: {},
        })
      ).json(),
    );
    const six = Array.from({ length: 6 }, (_, index) => ({
      photoId: `5555555${index}-5555-5555-5555-555555555555`,
      contentBase64: JPEG_BASE64,
    }));
    const tooMany = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/photos`,
      headers: auth,
      payload: { photos: six },
    });
    expect(tooMany.statusCode).toBe(400);

    const other = await registerSession(app, "vision-grouping-other@test.kitcollective");
    const foreign = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${jobId}/photos`,
      headers: { authorization: `Bearer ${other.accessToken}` },
      payload: { photos: six.slice(0, 1) },
    });
    expect(foreign.statusCode).toBe(404);
  });

  it("keeps every group with its confidence when one group is weak", async () => {
    groups = [
      { photoIds: [PHOTO_A, PHOTO_B], confidence: 90 },
      { photoIds: [PHOTO_C], confidence: 60 },
      { photoIds: [PHOTO_D], confidence: 30 },
    ];
    const suggest = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/grouping/suggest",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        photos: [PHOTO_A, PHOTO_B, PHOTO_C, PHOTO_D].map((photoId) => ({
          photoId,
          contentBase64: JPEG_BASE64,
        })),
      },
    });
    const { jobId } = visionSuggestResponseSchema.parse(suggest.json());
    const job = await waitForJob(app, token, jobId);
    expect(job.status).toBe("ready");
    expect(job.grouping?.groups.map((group) => group.confidence)).toEqual([90, 60, 30]);
  });
});

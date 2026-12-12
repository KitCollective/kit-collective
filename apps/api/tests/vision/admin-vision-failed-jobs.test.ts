import "reflect-metadata";
import {
  adminVisionFailedJobListSchema,
  adminVisionImproveListSchema,
  adminVisionLabelListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { createDb, type Db, resetDatabase, user, visionLog } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../dist/app.module.js";
import { DATABASE_URL, migrationsFolder } from "./vision-queue-harness.js";

const PHOTO_KEY = "vision-identity/held/0.jpg";
const MODEL_TEXT = "model says: a red home shirt";

/** What a failed job may never carry to the admin. */
const SECRETS = [PHOTO_KEY, MODEL_TEXT, "payload", "photoKeys", "userId"];

describe("the admin list of failed Vision jobs", () => {
  let app: NestFastifyApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let staffToken: string;
  let collectorToken: string;
  let collectorId: string;

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  const get = (url: string, token: string | null) =>
    app.inject({
      method: "GET",
      url: `/v1${url}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  async function job(over: Partial<typeof visionLog.$inferInsert>) {
    const [row] = await db
      .insert(visionLog)
      .values({
        userId: collectorId,
        kind: "identity",
        status: "failed",
        attempts: 4,
        lastError: "http_503",
        payload: { identityPhotos: [{ key: PHOTO_KEY }] },
        photoKeys: JSON.stringify([PHOTO_KEY]),
        model: MODEL_TEXT,
        ...over,
      })
      .returning();
    if (!row) {
      throw new Error("expected a vision_log row");
    }
    return row;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    const created = createDb(DATABASE_URL);
    db = created.db;
    closeDb = () => created.pool.end();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const staff = await register("failed-jobs-staff@example.com");
    staffToken = staff.accessToken;
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.user.id));
    const collector = await register("failed-jobs-collector@example.com");
    collectorToken = collector.accessToken;
    collectorId = collector.user.id;
  });

  beforeEach(async () => {
    await db.delete(visionLog);
  });

  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("refuses a Collector and a caller with no session", async () => {
    await job({});
    expect((await get("/admin/vision/failed", collectorToken)).statusCode).toBe(403);
    expect((await get("/admin/vision/failed", null)).statusCode).toBe(401);
  });

  it("lists a failed job of each type with its code and tries, the last to fail first", async () => {
    const read = await job({ updatedAt: new Date("2026-12-01T10:00:00.000Z") });
    const grouping = await job({
      kind: "grouping",
      attempts: 1,
      lastError: "error",
      updatedAt: new Date("2026-12-02T10:00:00.000Z"),
    });

    const response = await get("/admin/vision/failed", staffToken);
    expect(response.statusCode, response.body).toBe(200);
    const list = adminVisionFailedJobListSchema.parse(JSON.parse(response.body));
    expect(list.total).toBe(2);
    expect(list.views.failed).toBe(2);
    expect(list.rows).toEqual([
      {
        jobId: grouping.id,
        type: "group",
        code: "error",
        attempts: 1,
        createdAt: grouping.createdAt.toISOString(),
        updatedAt: "2026-12-02T10:00:00.000Z",
      },
      {
        jobId: read.id,
        type: "identify",
        code: "http_503",
        attempts: 4,
        createdAt: read.createdAt.toISOString(),
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
    ]);
  });

  it("leaves out pending, ready and noop jobs", async () => {
    await job({ status: "pending", lastError: null, attempts: 1 });
    await job({ status: "ready", lastError: null, attempts: 1 });
    await job({ status: "noop", lastError: null, attempts: 1 });
    const failed = await job({ lastError: "stale" });

    const list = adminVisionFailedJobListSchema.parse(
      JSON.parse((await get("/admin/vision/failed", staffToken)).body),
    );
    expect(list.rows.map((row) => row.jobId)).toEqual([failed.id]);
    expect(list.total).toBe(1);
  });

  it("holds no payload, photo key, model text or Collector in the answer", async () => {
    await job({});
    await job({ kind: "grouping" });
    const body = (await get("/admin/vision/failed", staffToken)).body;
    expect(SECRETS.filter((secret) => body.includes(secret))).toEqual([]);
    expect(body).not.toContain(collectorId);
  });

  it("pages to the end, each job once", async () => {
    const stamp = new Date("2026-12-01T10:00:00.000Z");
    await db.insert(visionLog).values(
      Array.from({ length: 30 }, () => ({
        userId: collectorId,
        kind: "identity" as const,
        status: "failed" as const,
        lastError: "timeout",
        updatedAt: stamp,
      })),
    );
    const ids: string[] = [];
    for (const offset of [0, 25]) {
      const page = adminVisionFailedJobListSchema.parse(
        JSON.parse((await get(`/admin/vision/failed?limit=25&offset=${offset}`, staffToken)).body),
      );
      expect(page.total).toBe(30);
      ids.push(...page.rows.map((row) => row.jobId));
    }
    expect(new Set(ids).size).toBe(30);
    expect((await get("/admin/vision/failed?limit=101", staffToken)).statusCode).toBe(400);
  });

  it("counts the failed jobs on the other Vision views too", async () => {
    await job({});
    const labels = adminVisionLabelListSchema.parse(
      JSON.parse((await get("/admin/vision/labels", staffToken)).body),
    );
    const improve = adminVisionImproveListSchema.parse(
      JSON.parse((await get("/admin/vision/improve", staffToken)).body),
    );
    expect(labels.views.failed).toBe(1);
    expect(improve.views.failed).toBe(1);
  });
});

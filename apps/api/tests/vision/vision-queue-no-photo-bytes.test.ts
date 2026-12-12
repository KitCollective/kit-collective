import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { identitySessionSchema, visionSuggestResponseSchema } from "@kit/api-contract";
import { createDb, type Db, resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../../dist/app.module.js";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionInferenceResult,
} from "../../dist/vision/vision.adapter.js";
import { VISION_ADAPTER } from "../../dist/vision/vision.adapter.js";
import { VisionQueueService } from "../../dist/vision/vision-queue.service.js";
import { DATABASE_URL, migrationsFolder } from "./vision-queue-harness.js";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";
const PHOTO_BYTES = Buffer.from(JPEG_BASE64, "base64");

/**
 * Any way the photo could sit in a row: base64 (whole or a run of it), hex, or a byte array. A
 * row's jsonb prints with spaces, so they are taken out first.
 */
function holdsPhoto(row: string): boolean {
  const text = row.replace(/\s+/g, "");
  const hex = PHOTO_BYTES.toString("hex");
  return (
    text.includes(JPEG_BASE64) ||
    text.includes(JPEG_BASE64.slice(20, 60)) ||
    text.includes(hex.slice(0, 40)) ||
    text.includes(JSON.stringify(Uint8Array.from(PHOTO_BYTES)).slice(0, 40)) ||
    text.includes(JSON.stringify([...PHOTO_BYTES.subarray(0, 12)]).slice(1, -1))
  );
}

/** Holds every provider call until the test lets go, so the rows are read while queued. */
class HeldVision implements VisionAdapter {
  private release!: () => void;
  private readonly released = new Promise<void>((resolve) => {
    this.release = resolve;
  });

  letGo(): void {
    this.release();
  }

  async infer(): Promise<VisionInferenceResult | null> {
    await this.released;
    return { type: "home", confidences: { overall: 90, kitType: 90 } };
  }

  async inferGrouping(): Promise<VisionGroupingInferenceResult | null> {
    await this.released;
    return null;
  }
}

describe("photo bytes and the Vision queue", () => {
  let app: NestFastifyApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let token: string;
  let userId: string;
  const vision = new HeldVision();

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    const created = createDb(DATABASE_URL);
    db = created.db;
    closeDb = () => created.pool.end();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(VISION_ADAPTER)
      .useValue(vision)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const registered = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: "no-bytes@test.kitcollective", password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(registered.body));
    token = session.accessToken;
    userId = session.user.id;
  }, 60_000);

  afterAll(async () => {
    vision.letGo();
    await app?.close();
    await closeDb?.();
  });

  async function rowsAsText(): Promise<string[]> {
    const result = await db.execute<{ row: string }>(
      sql`SELECT row_to_json(vision_log)::text AS row FROM vision_log`,
    );
    return result.rows.map((row) => row.row);
  }

  it("keeps only photo-store keys on the queue rows of every endpoint that sends photos", async () => {
    // The check itself sees a photo carried in a payload, the way the BullMQ job held it.
    expect(
      holdsPhoto(JSON.stringify({ identityPhotos: [{ bytes: Uint8Array.from(PHOTO_BYTES) }] })),
    ).toBe(true);
    expect(holdsPhoto(JSON.stringify({ contentBase64: JPEG_BASE64 }))).toBe(true);
    expect(holdsPhoto(`{"bytes": {"0": 255, "1": 216, "2": 255, "3": 224, "4": 0, "5": 16}}`)).toBe(
      true,
    );

    const auth = { authorization: `Bearer ${token}` };
    const identity = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/suggest",
      headers: auth,
      payload: { photos: [{ role: "front", contentBase64: JPEG_BASE64 }] },
    });
    expect(identity.statusCode).toBe(202);

    const grouping = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/grouping/suggest",
      headers: auth,
      payload: {
        photos: [
          { photoId: randomUUID(), contentBase64: JPEG_BASE64 },
          { photoId: randomUUID(), contentBase64: JPEG_BASE64 },
        ],
      },
    });
    expect(grouping.statusCode).toBe(202);

    const opened = await app.inject({
      method: "POST",
      url: "/v1/collection/vision/grouping/jobs",
      headers: auth,
      payload: {},
    });
    const { jobId: feedId } = visionSuggestResponseSchema.parse(opened.json());
    const appended = await app.inject({
      method: "POST",
      url: `/v1/collection/vision/grouping/jobs/${feedId}/photos`,
      headers: auth,
      payload: { photos: [{ photoId: randomUUID(), contentBase64: JPEG_BASE64 }] },
    });
    expect(appended.statusCode).toBe(202);

    // Save starts a read of the jersey's first photo when the app had none.
    const saved = await app.get(VisionQueueService).enqueueFromSave(userId, PHOTO_BYTES);

    await vi.waitFor(async () => {
      const queued = await db.execute<{ id: string }>(
        sql`SELECT id FROM vision_log WHERE status = 'pending' AND locked_until IS NOT NULL`,
      );
      expect(queued.rows.length).toBeGreaterThan(0);
    });
    const rows = await rowsAsText();
    expect(rows.length).toBe(4);
    expect(rows.filter(holdsPhoto)).toEqual([]);
    // What a job runs from is a key into the photo store.
    const payloads = await db.execute<{ id: string; payload: unknown }>(
      sql`SELECT id, payload FROM vision_log WHERE kind = 'identity'`,
    );
    const fromSave = payloads.rows.find((row) => row.id === saved);
    expect(JSON.stringify(fromSave?.payload)).toMatch(/"key":"vision-identity\//);

    vision.letGo();
    await vi.waitFor(async () => {
      const left = await db.execute<{ id: string }>(
        sql`SELECT id FROM vision_log WHERE status = 'pending' AND kind = 'identity'`,
      );
      expect(left.rows).toEqual([]);
    });
    expect((await rowsAsText()).filter(holdsPhoto)).toEqual([]);
  });
});

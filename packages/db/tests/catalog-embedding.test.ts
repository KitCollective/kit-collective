import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CATALOG_EMBEDDING_DIMENSIONS,
  club,
  country,
  createDb,
  kit,
  kitEmbedding,
  season,
  user,
  visionLog,
  visionMatchLog,
} from "../src/index.js";
import { resetDatabase } from "../src/migrate.js";
import { resolveKitDbTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "../migrations");
const DATABASE_URL = resolveKitDbTestDatabaseUrl();

function unitVector(index: number): number[] {
  const vector = new Array<number>(CATALOG_EMBEDDING_DIMENSIONS).fill(0);
  vector[index] = 1;
  return vector;
}

describe("kit_embedding and vision_match_log", () => {
  const { db, pool } = createDb(DATABASE_URL);
  let kitId: string;

  beforeAll(async () => {
    await resetDatabase(DATABASE_URL, migrationsFolder);
    const [dk] = await db
      .select({ id: country.id })
      .from(country)
      .where(sql`${country.iso3166} = 'DK'`);
    const [aClub] = await db.insert(club).values({ countryId: dk!.id }).returning();
    const [aSeason] = await db
      .insert(season)
      .values({
        label: "2024/25",
        startsOn: "2024-07-01",
        endsOn: "2025-06-30",
        calendarKind: "split_year",
      })
      .returning();
    const [aKit] = await db
      .insert(kit)
      .values({ clubId: aClub!.id, seasonId: aSeason!.id, type: "home" })
      .returning();
    kitId = aKit!.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  it("stores one vector per kit, model and model version", async () => {
    const row = {
      kitId,
      model: "test/model",
      modelVersion: "v1",
      embedding: unitVector(0),
      sourceTextHash: "hash-1",
    };
    await db.insert(kitEmbedding).values(row);
    await db.insert(kitEmbedding).values({ ...row, modelVersion: "v2" });

    await expect(db.insert(kitEmbedding).values(row)).rejects.toThrow();
    const [stored] = await db
      .select({ embedding: kitEmbedding.embedding })
      .from(kitEmbedding)
      .where(sql`${kitEmbedding.modelVersion} = 'v1'`);
    expect(stored!.embedding).toHaveLength(CATALOG_EMBEDDING_DIMENSIONS);
    expect(stored!.embedding[0]).toBe(1);
  });

  it("refuses a vector of another dimension", async () => {
    await expect(
      db.insert(kitEmbedding).values({
        kitId,
        model: "test/model",
        modelVersion: "v3",
        embedding: [1, 0, 0],
        sourceTextHash: "hash-short",
      }),
    ).rejects.toThrow();
  });

  it("has an HNSW index with cosine distance on the kit vectors", async () => {
    const { rows } = await pool.query<{ indexdef: string }>(
      "SELECT indexdef FROM pg_indexes WHERE tablename = 'kit_embedding'",
    );
    expect(rows.map((row) => row.indexdef).join("\n")).toMatch(
      /USING hnsw \(embedding vector_cosine_ops\)/,
    );
  });

  it("has an index on the Vision job, so deleting a Vision job does not scan the match log", async () => {
    const { rows } = await pool.query<{ indexdef: string }>(
      "SELECT indexdef FROM pg_indexes WHERE tablename = 'vision_match_log'",
    );
    expect(rows.map((row) => row.indexdef).join("\n")).toMatch(/\(vision_job_id\)/);
  });

  it("removes a collector's match log rows when the user row goes", async () => {
    const [collector] = await db
      .insert(user)
      .values({ email: "match@example.com", passwordHash: "hash", handle: "match-user" })
      .returning();
    const [job] = await db.insert(visionLog).values({ userId: collector!.id }).returning();
    await db.insert(visionMatchLog).values({
      userId: collector!.id,
      visionJobId: job!.id,
      catalogKitId: kitId,
      model: "test/model",
      modelVersion: "v1",
      embedding: unitVector(1),
    });

    // The account-closing path deletes vision_log before the user; the match log must follow both.
    await db.delete(visionLog).where(sql`${visionLog.userId} = ${collector!.id}`);
    const afterJob = await db.select().from(visionMatchLog);
    expect(afterJob).toHaveLength(0);

    // The user row cannot go while vision_log still points at it, so the cascade on user_id is read
    // from the catalog of constraints; the account-closing test in apps/api covers the whole path.
    const { rows } = await pool.query<{ column: string; rule: string }>(
      `SELECT kcu.column_name AS column, rc.delete_rule AS rule
         FROM information_schema.referential_constraints rc
         JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = rc.constraint_name
        WHERE kcu.table_name = 'vision_match_log'
        ORDER BY kcu.column_name`,
    );
    expect(rows).toEqual([
      { column: "catalog_kit_id", rule: "CASCADE" },
      { column: "user_id", rule: "CASCADE" },
      { column: "vision_job_id", rule: "CASCADE" },
    ]);
  });
});

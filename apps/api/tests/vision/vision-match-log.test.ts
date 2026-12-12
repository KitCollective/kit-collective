import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema } from "@kit/api-contract";
import { createDb, resetDatabase, visionLog, visionMatchLog } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../dist/app.module.js";
import { visionReadMatchText } from "../../src/catalog/vision-read-text.js";
import { logConfirmedMatch } from "../../src/vision/vision-match-log.js";
import { type SeededCatalog, seedMatchingCatalog } from "../catalog/catalog-fixture.js";
import { hashingEmbedder } from "../catalog/hashing-embedder.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);
const DATABASE_URL = process.env.API_TEST_DATABASE_URL!;

type Account = { id: string; token: string };

const READ = {
  clubHint: "Brondby",
  seasonHint: "2024/25",
  kitType: "home",
  manufacturerHint: "Hummel",
} as const;

describe("Logging a match the Collector confirmed", () => {
  let app: NestFastifyApplication;
  const { db, pool } = createDb(DATABASE_URL, { statementTimeoutMillis: 0 });
  const embedder = hashingEmbedder();
  let catalog: SeededCatalog;
  let counter = 0;

  async function register(): Promise<Account> {
    counter += 1;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: `match-${counter}@example.com`, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, token: session.accessToken };
  }

  async function visionJob(userId: string): Promise<string> {
    const [job] = await db.insert(visionLog).values({ userId, status: "ready" }).returning();
    return job!.id;
  }

  const matchRows = (userId: string) =>
    db.select().from(visionMatchLog).where(eq(visionMatchLog.userId, userId));

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    catalog = await seedMatchingCatalog(db);
  });

  beforeEach(() => {
    embedder.calls.length = 0;
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("writes the vector of Vision's read text, the kit, the job and the model", async () => {
    const collector = await register();
    const job = await visionJob(collector.id);

    await logConfirmedMatch(db, embedder, {
      userId: collector.id,
      visionJobId: job,
      catalogKitId: catalog.kitIds["bif-home-24"]!,
      read: READ,
    });

    const rows = await matchRows(collector.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      visionJobId: job,
      catalogKitId: catalog.kitIds["bif-home-24"],
      model: "test/hashing",
      modelVersion: "v1",
    });
    const [expected] = await hashingEmbedder().embed([visionReadMatchText(READ)]);
    expect(rows[0]!.embedding.map((value) => value.toFixed(5))).toEqual(
      expected!.map((value) => value.toFixed(5)),
    );
    expect(embedder.calls).toEqual([[visionReadMatchText(READ)]]);
  });

  it("stores no text, photo or model output: only ids, the model and the vector", async () => {
    const collector = await register();
    await logConfirmedMatch(db, embedder, {
      userId: collector.id,
      visionJobId: await visionJob(collector.id),
      catalogKitId: catalog.kitIds["fck-home-24"]!,
      read: { clubHint: "FCK" },
    });

    const [row] = await matchRows(collector.id);
    expect(Object.keys(row!).sort()).toEqual([
      "catalogKitId",
      "createdAt",
      "embedding",
      "id",
      "model",
      "modelVersion",
      "userId",
      "visionJobId",
    ]);
  });

  it.each([
    ["a printed player name", { ...READ, playerHint: "Daniel Wass" }],
    ["photo bytes", { ...READ, photo: new Uint8Array([255, 216, 255, 224]) }],
    ["an image as text", { ...READ, clubHint: "data:image/jpeg;base64,/9j/4AAQSkZJRg" }],
    ["the raw model output", { ...READ, visionRaw: '{"clubHint":"Brondby"}' }],
    ["free text from the Collector", { ...READ, note: "Min fars trøje" }],
  ])("refuses %s and writes nothing, embeds nothing", async (_name, read) => {
    const collector = await register();

    await expect(
      logConfirmedMatch(db, embedder, {
        userId: collector.id,
        visionJobId: await visionJob(collector.id),
        catalogKitId: catalog.kitIds["bif-home-24"]!,
        read,
      }),
    ).rejects.toThrow();

    expect(await matchRows(collector.id)).toEqual([]);
    expect(embedder.calls).toEqual([]);
  });

  it("refuses a Vision job of another Collector", async () => {
    const owner = await register();
    const other = await register();
    const job = await visionJob(owner.id);

    await expect(
      logConfirmedMatch(db, embedder, {
        userId: other.id,
        visionJobId: job,
        catalogKitId: catalog.kitIds["bif-home-24"]!,
        read: READ,
      }),
    ).rejects.toThrow(/not this Collector's Vision job/);
    expect(await matchRows(other.id)).toEqual([]);
  });

  it("removes the Collector's rows when they close their account", async () => {
    const leaving = await register();
    const staying = await register();
    for (const collector of [leaving, staying]) {
      await logConfirmedMatch(db, embedder, {
        userId: collector.id,
        visionJobId: await visionJob(collector.id),
        catalogKitId: catalog.kitIds["bif-home-24"]!,
        read: READ,
      });
    }

    const response = await app.inject({
      method: "DELETE",
      url: "/v1/identity/me",
      headers: { authorization: `Bearer ${leaving.token}` },
    });

    expect(response.statusCode).toBeLessThan(300);
    expect(await matchRows(leaving.id)).toEqual([]);
    expect(await matchRows(staying.id)).toHaveLength(1);
  });
});

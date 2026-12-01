import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminVisionImproveListSchema,
  adminVisionImproveRowSchema,
  adminVisionLabelListSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  resetDatabase,
  user,
  visionImprove,
  visionLog,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { waitForBlockedQueries } from "./helpers/blocked-queries.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const CLUB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MISSING = "550e8400-e29b-41d4-a716-446655440099";
const STAMP = new Date("2026-01-01T00:00:00.000Z");
const ROWS = 120;

type Action = "apply" | "dismiss";
type NewImprove = typeof visionImprove.$inferInsert;

describe("A Vision improve is decided once, and the Vision tables page", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staffToken: string;
  let staffId: string;

  const decide = (id: string, action: Action) =>
    app.inject({
      method: "POST",
      url: `/v1/admin/vision/improve/${id}/${action}`,
      headers: { authorization: `Bearer ${staffToken}` },
    });

  async function read<T>(url: string, schema: { parse: (body: unknown) => T }): Promise<T> {
    const response = await app.inject({
      method: "GET",
      url: `/v1${url}`,
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return schema.parse(JSON.parse(response.body));
  }

  async function propose(over: Partial<NewImprove> = {}) {
    const [row] = await db
      .insert(visionImprove)
      .values({
        kind: "alias",
        fingerprint: crypto.randomUUID(),
        text: "FCK",
        entityType: "club",
        entityId: CLUB,
        updatedAt: STAMP,
        ...over,
      })
      .returning();
    if (!row) {
      throw new Error("expected a Vision improve");
    }
    return row;
  }

  async function stored(id: string) {
    const [row] = await db.select().from(visionImprove).where(eq(visionImprove.id, id));
    return row;
  }

  const aliases = () =>
    db.select({ text: catalogLabel.text }).from(catalogLabel).where(eq(catalogLabel.kind, "alias"));

  /** Runs `body` while a trigger refuses the write that `when` names. */
  async function whileFailing(when: string, body: () => Promise<void>) {
    await pool.query(
      "CREATE FUNCTION refuse_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
    );
    await pool.query(
      `CREATE CONSTRAINT TRIGGER refuse_write AFTER ${when} FOR EACH ROW EXECUTE FUNCTION refuse_write()`,
    );
    try {
      await body();
    } finally {
      await pool.query("DROP FUNCTION refuse_write() CASCADE");
    }
  }

  /** Holds the row, starts every decision, and lets them go at the same moment. */
  async function race(id: string, actions: Action[]) {
    const gate = await pool.connect();
    try {
      await gate.query("BEGIN");
      await gate.query("SELECT id FROM vision_improve WHERE id = $1 FOR UPDATE", [id]);
      const running = Promise.all(actions.map((action) => decide(id, action)));
      await waitForBlockedQueries(pool, actions.length);
      await gate.query("COMMIT");
      return await running;
    } finally {
      await gate.query("ROLLBACK");
      gate.release();
    }
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    ({ db, pool } = createDb(DATABASE_URL));
    const registered = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: "vision-states-staff@example.com", password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(registered.body));
    staffToken = session.accessToken;
    staffId = session.user.id;
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staffId));

    const [denmark] = await db.insert(country).values({ iso3166: "DK" }).returning();
    if (!denmark) {
      throw new Error("expected a country");
    }
    await db.insert(club).values({ id: CLUB, countryId: denmark.id, kind: "club" });
  });

  beforeEach(async () => {
    await db.delete(visionImprove);
    await db.delete(visionLog);
    await db.delete(catalogLabel);
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  describe.each(["applied", "noted", "dismissed"] as const)("on a row that is %s", (status) => {
    it.each(["apply", "dismiss"] as const)("%s answers 409 and changes nothing", async (action) => {
      const row = await propose({ status, kind: status === "noted" ? "seed" : "alias" });
      const response = await decide(row.id, action);

      expect(response.statusCode).toBe(409);
      expect(JSON.parse(response.body).message).toBe(`This Vision improve is already ${status}.`);
      expect(await stored(row.id)).toEqual(row);
      expect(await aliases()).toEqual([]);
    });
  });

  it("applies an alias once, and refuses the second Apply", async () => {
    const row = await propose();
    const first = await decide(row.id, "apply");
    expect(first.statusCode).toBe(200);
    expect(adminVisionImproveRowSchema.parse(JSON.parse(first.body)).status).toBe("applied");
    expect((await decide(row.id, "apply")).statusCode).toBe(409);
    expect(await aliases()).toEqual([{ text: "FCK" }]);
  });

  it("answers 404 for a row that does not exist", async () => {
    expect((await decide(MISSING, "apply")).statusCode).toBe(404);
    expect((await decide(MISSING, "dismiss")).statusCode).toBe(404);
  });

  it("leaves a row open when its alias cannot be written", async () => {
    const row = await propose({ entityType: "season" });
    expect((await decide(row.id, "apply")).statusCode).toBe(400);
    expect(await stored(row.id)).toEqual(row);
  });

  it("creates one alias when two Applies run at the same moment", async () => {
    const row = await propose();
    const responses = await race(row.id, ["apply", "apply"]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(await aliases()).toEqual([{ text: "FCK" }]);
    expect((await stored(row.id))?.status).toBe("applied");
  });

  it("lets only one of Apply and Dismiss win", async () => {
    const row = await propose();
    const [apply, dismiss] = await race(row.id, ["apply", "dismiss"]);
    expect([apply?.statusCode, dismiss?.statusCode].sort()).toEqual([200, 409]);
    const applied = apply?.statusCode === 200;
    expect((await stored(row.id))?.status).toBe(applied ? "applied" : "dismissed");
    expect(await aliases()).toEqual(applied ? [{ text: "FCK" }] : []);
  });

  it("applies when another writer adds the same alias at the same moment", async () => {
    const row = await propose();
    const gate = await pool.connect();
    try {
      await gate.query("BEGIN");
      await gate.query(
        "INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text, source) SELECT 'club', $1, locale, 'alias', 'FCK', 'seed' FROM unnest(enum_range(NULL::label_locale)) AS locale",
        [CLUB],
      );
      const running = decide(row.id, "apply");
      await waitForBlockedQueries(pool, 1);
      await gate.query("COMMIT");

      expect((await running).statusCode).toBe(200);
      expect((await stored(row.id))?.status).toBe("applied");
    } finally {
      await gate.query("ROLLBACK");
      gate.release();
    }
  });

  it.each(["UPDATE ON vision_improve", "UPDATE ON vision_improve DEFERRABLE INITIALLY DEFERRED"])(
    "leaves no alias behind when the status update fails (%s)",
    async (when) => {
      const row = await propose();
      await whileFailing(when, async () => {
        expect((await decide(row.id, "apply")).statusCode).toBe(500);
      });
      expect(await aliases()).toEqual([]);
      expect(await stored(row.id)).toEqual(row);
    },
  );

  it("leaves the row open when the alias insert fails", async () => {
    const row = await propose();
    await whileFailing("INSERT ON catalog_label", async () => {
      expect((await decide(row.id, "apply")).statusCode).toBe(500);
    });
    expect(await aliases()).toEqual([]);
    expect(await stored(row.id)).toEqual(row);
  });

  it("pages the proposals to the end, each once, when all have the same time", async () => {
    await db.insert(visionImprove).values(
      Array.from({ length: ROWS }, (_, index) => ({
        kind: "seed" as const,
        fingerprint: `seed-${index}`,
        text: `Seed ${index}`,
        updatedAt: STAMP,
      })),
    );
    await propose({ status: "dismissed" });

    const ids: string[] = [];
    for (const offset of [0, 50, 100]) {
      const page = await read(
        `/admin/vision/improve?limit=50&offset=${offset}`,
        adminVisionImproveListSchema,
      );
      expect(page.total).toBe(ROWS);
      ids.push(...page.rows.map((row) => row.id));
    }
    expect(ids).toEqual([...new Set(ids)].sort());
    expect(ids).toHaveLength(ROWS);
  });

  it("pages the Vision labels to the end, each once, when all have the same time", async () => {
    await db.insert(visionLog).values(
      Array.from({ length: ROWS }, () => ({
        userId: staffId,
        evalClass: "accepted" as const,
        createdAt: STAMP,
      })),
    );

    const ids: string[] = [];
    for (const offset of [0, 50, 100]) {
      const page = await read(
        `/admin/vision/labels?limit=50&offset=${offset}`,
        adminVisionLabelListSchema,
      );
      expect(page.total).toBe(ROWS);
      ids.push(...page.rows.map((row) => row.jobId));
    }
    expect(ids).toEqual([...new Set(ids)].sort());
    expect(ids).toHaveLength(ROWS);
  });
});

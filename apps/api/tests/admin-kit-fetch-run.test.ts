import "reflect-metadata";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { identitySessionSchema } from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  externalId,
  league,
  resetDatabase,
  season,
  user,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHttpFkListingIngestClient,
  FK_LISTING_INGEST,
} from "../dist/admin/fk-listing-ingest.js";
import { KIT_FETCH_HEARTBEAT_MS } from "../dist/admin/kit-fetch-run.service.js";
import { AppModule } from "../dist/app.module.js";
import { apiServerOptions } from "../dist/config/server-options.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const UNKNOWN = "550e8400-e29b-41d4-a716-446655440099";
const TIMEOUT_MESSAGE = "Football Kit Archive ingest timed out. Try Fetch kits again.";
const INTERRUPTED = "Fetch kits was interrupted. Try Fetch kits again.";

type Answer = (response: ServerResponse) => void;

const answer =
  (status: number, body: string): Answer =>
  (response) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(body);
  };
const fetched = answer(200, JSON.stringify({ kitsUpserted: 2, photosWritten: 1 }));

describe("Fetch kits runs in the background", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: string;
  let collector: string;
  let clubId: string;
  let clubWithoutTm: string;
  let seasonId: string;
  let otherSeasonId: string;

  /** The listing host. A request waits until a test answers it. */
  let listing: Server;
  let asked: string[];
  let open: ServerResponse[];
  const listingEnv: NodeJS.ProcessEnv = {};

  async function register(email: string): Promise<string> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body)).accessToken;
  }

  const url = (ofClub = clubId, ofSeason = seasonId) =>
    `/v1/admin/catalog/clubs/${ofClub}/seasons/${ofSeason}/kits/fetch`;

  async function call(method: "GET" | "POST", target = url(), token: string | null = staff) {
    const response = await app.inject({
      method,
      url: target,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    return { status: response.statusCode, body: JSON.parse(response.body) };
  }

  const start = (target?: string) => call("POST", target);
  const latest = async (target?: string) => (await call("GET", target)).body.run;

  async function listingAsked(times: number) {
    await vi.waitFor(() => expect(asked).toHaveLength(times), { timeout: 10_000 });
  }

  async function ended() {
    return vi.waitFor(
      async () => {
        const run = await latest();
        expect(run.state).not.toBe("running");
        return run;
      },
      { timeout: 10_000 },
    );
  }

  async function reply(with_: Answer) {
    const response = open.shift();
    if (!response) {
      throw new Error("The listing host was not asked");
    }
    with_(response);
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    listing = createServer((request: IncomingMessage, response) => {
      asked.push(request.url ?? "");
      open.push(response);
    });
    await new Promise<void>((resolve) => listing.listen(0, "127.0.0.1", resolve));
    // SAFETY: a TCP server that listens has an AddressInfo.
    const { port } = listing.address() as AddressInfo;
    listingEnv.FKAPI_BASE_URL = `http://127.0.0.1:${port}`;
    listingEnv.FK_LISTING_INGEST_TOKEN = "listing-secret";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(FK_LISTING_INGEST)
      .useValue(createHttpFkListingIngestClient({ env: listingEnv }))
      .overrideProvider(KIT_FETCH_HEARTBEAT_MS)
      .useValue(50)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    collector = await register("kit-fetch-collector@example.com");
    staff = await register("kit-fetch-staff@example.com");
    await db
      .update(user)
      .set({ role: "admin" })
      .where(eq(user.email, "kit-fetch-staff@example.com"));

    const [denmark] = await db.insert(country).values({ iso3166: "DK" }).returning();
    const [superliga] = await db.insert(league).values({ countryId: denmark!.id }).returning();
    const clubs = await db
      .insert(club)
      .values([{ countryId: denmark!.id }, { countryId: denmark!.id }])
      .returning();
    clubId = clubs[0]!.id;
    clubWithoutTm = clubs[1]!.id;
    const seasons = await db
      .insert(season)
      .values(
        [2010, 2011].map((year) => ({
          leagueId: superliga!.id,
          label: `${year}/${year - 1999}`,
          startsOn: `${year}-07-01`,
          endsOn: `${year + 1}-06-30`,
          calendarKind: "split_year" as const,
        })),
      )
      .returning();
    seasonId = seasons[0]!.id;
    otherSeasonId = seasons[1]!.id;
    await db.insert(catalogLabel).values(
      clubs.map((row) => ({
        entityType: "club" as const,
        entityId: row.id,
        locale: "en" as const,
        kind: "label" as const,
        text: "FC Copenhagen",
        source: "seed" as const,
      })),
    );
    await db
      .insert(externalId)
      .values({ entityType: "club", entityId: clubId, system: "transfermarkt", value: "190" });
  });

  beforeEach(async () => {
    asked = [];
    open = [];
    await pool.query("DELETE FROM kit_fetch_run");
  });

  afterEach(async () => {
    for (const response of open) {
      response.destroy();
    }
    await vi.waitFor(async () => {
      const { rows } = await pool.query("SELECT 1 FROM kit_fetch_run WHERE state = 'running'");
      expect(rows).toHaveLength(0);
    });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    listing.closeAllConnections();
    await new Promise((resolve) => listing.close(resolve));
  });

  it("answers 202 with the run while the listing host is still working", async () => {
    const started = await start();

    expect(started.status).toBe(202);
    expect(started.body).toEqual({
      id: expect.any(String),
      state: "running",
      startedAt: expect.any(String),
    });
    await listingAsked(1);
    expect(asked).toEqual([
      "/ingest?clubTransfermarktId=190&season=2010%2F11&clubLabel=FC+Copenhagen",
    ]);
    expect(await latest()).toEqual(started.body);
  });

  it("holds the counts, the start and the end when it succeeds", async () => {
    const started = await start();
    await listingAsked(1);
    await reply(fetched);

    const run = await ended();
    expect(run).toEqual({
      id: started.body.id,
      state: "succeeded",
      kitsUpserted: 2,
      photosWritten: 1,
      startedAt: started.body.startedAt,
      finishedAt: expect.any(String),
    });
    expect(Date.parse(run.finishedAt)).toBeGreaterThanOrEqual(Date.parse(run.startedAt));
  });

  it("gives a second start the run that is running", async () => {
    const first = await start();
    const second = await start();

    expect(second.status).toBe(202);
    expect(second.body).toEqual(first.body);
    await listingAsked(1);
  });

  it("starts one run when many start at the same time", async () => {
    const starts = await Promise.all(Array.from({ length: 8 }, () => start()));

    expect(starts.map((started) => started.status)).toEqual(Array(8).fill(202));
    expect(new Set(starts.map((started) => started.body.id)).size).toBe(1);
    await listingAsked(1);
    const { rows } = await pool.query("SELECT 1 FROM kit_fetch_run");
    expect(rows).toHaveLength(1);
  });

  it("starts another run after the first has ended, and shows the newest", async () => {
    const first = await start();
    await listingAsked(1);
    await reply(fetched);
    await ended();

    const second = await start();
    expect(second.body.id).not.toBe(first.body.id);
    expect((await latest()).id).toBe(second.body.id);
  });

  it("keeps the runs of two seasons apart", async () => {
    const first = await start();
    const other = await start(url(clubId, otherSeasonId));

    expect(other.body.id).not.toBe(first.body.id);
    expect((await latest()).id).toBe(first.body.id);
    expect((await latest(url(clubId, otherSeasonId))).id).toBe(other.body.id);
    await listingAsked(2);
  });

  it("has no run before the first start", async () => {
    expect(await call("GET")).toEqual({ status: 200, body: { run: null } });
  });

  it.each([
    ["400", answer(400, JSON.stringify({ error: "Bad season" })), "Bad season"],
    ["400 without a sentence", answer(400, "{}"), "Invalid FK listing ingest query"],
    ["401", answer(401, "{}"), "FK listing ingest is not configured"],
    ["502", answer(502, JSON.stringify({ error: "Wayback refused" })), "Wayback refused"],
    ["502 without a sentence", answer(502, "<html>"), "Football Kit Archive listing failed"],
    ["503", answer(503, JSON.stringify({ error: "No token" })), "No token"],
    ["418", answer(418, "{}"), "FK listing ingest failed (418)"],
    [
      "a dropped connection",
      (response: ServerResponse) => response.destroy(),
      "FK listing ingest failed",
    ],
    [
      "an answer cut off halfway",
      (response: ServerResponse) => {
        response.writeHead(200, { "content-length": "1000" });
        response.write("{", () => response.destroy());
      },
      "FK listing ingest failed",
    ],
    [
      "an answer of another shape",
      answer(200, JSON.stringify({ secret: "postgresql://kit:kit@db" })),
      "Fetch kits failed.",
    ],
  ])("fails with a safe sentence on %s", async (_name, with_, message) => {
    const started = await start();
    expect(started.status).toBe(202);
    await listingAsked(1);
    await reply(with_);

    expect(await ended()).toEqual({
      id: started.body.id,
      state: "failed",
      error: message,
      startedAt: started.body.startedAt,
      finishedAt: expect.any(String),
    });
  });

  it("fails with today's message when the listing host is not configured", async () => {
    const token = listingEnv.FK_LISTING_INGEST_TOKEN;
    delete listingEnv.FK_LISTING_INGEST_TOKEN;
    try {
      expect((await start()).status).toBe(202);
      expect((await ended()).error).toBe("FK listing ingest is not configured");
    } finally {
      listingEnv.FK_LISTING_INGEST_TOKEN = token;
    }
  });

  it("refuses at once what can never be fetched, and leaves no run", async () => {
    const refused = [
      [url(UNKNOWN, UNKNOWN), 404, "Club season not found"],
      [url(clubId, UNKNOWN), 404, "Club season not found"],
      [url(clubWithoutTm), 422, "Club has no Transfermarkt id"],
      [url("not-an-id"), 400, "Invalid club season"],
    ] as const;
    for (const [target, status, message] of refused) {
      const response = await start(target);
      expect(response.status).toBe(status);
      expect(response.body.message).toBe(message);
    }
    expect((await call("GET", url("not-an-id"))).status).toBe(400);
    const { rows } = await pool.query("SELECT 1 FROM kit_fetch_run");
    expect(rows).toHaveLength(0);
    expect(asked).toHaveLength(0);
  });

  describe("a run left running by a restart", () => {
    async function abandoned(age: string): Promise<string> {
      const { rows } = await pool.query(
        `INSERT INTO kit_fetch_run (club_id, season_id, state, started_at, heartbeat_at)
         VALUES ($1, $2, 'running', now() - interval '10 minutes', now() - $3::interval)
         RETURNING id`,
        [clubId, seasonId, age],
      );
      return rows[0].id;
    }

    it("is shown as failed, and the reads do not write", async () => {
      const id = await abandoned("2 minutes");

      const run = await latest();
      expect(run).toMatchObject({ id, state: "failed", error: INTERRUPTED });
      expect(Date.parse(run.finishedAt)).toBeLessThan(Date.now() - 100_000);
      const { rows } = await pool.query("SELECT state FROM kit_fetch_run");
      expect(rows).toEqual([{ state: "running" }]);
      await pool.query("DELETE FROM kit_fetch_run");
    });

    it("does not block the next start, and stays failed in the record", async () => {
      const id = await abandoned("2 minutes");

      const started = await start();
      expect(started.status).toBe(202);
      expect(started.body.id).not.toBe(id);
      await listingAsked(1);
      const { rows } = await pool.query("SELECT state, error FROM kit_fetch_run WHERE id = $1", [
        id,
      ]);
      expect(rows).toEqual([{ state: "failed", error: INTERRUPTED }]);
    });

    it("is still running while its heartbeat is recent", async () => {
      const id = await abandoned("20 seconds");

      expect(await latest()).toMatchObject({ id, state: "running" });
      expect((await start()).body.id).toBe(id);
      expect(asked).toHaveLength(0);
      await pool.query("DELETE FROM kit_fetch_run");
    });
  });

  it("keeps a long run alive by its heartbeat", async () => {
    const started = await start();
    await listingAsked(1);
    await pool.query("UPDATE kit_fetch_run SET heartbeat_at = now() - interval '5 minutes'");

    await vi.waitFor(
      async () => expect(await latest()).toMatchObject({ id: started.body.id, state: "running" }),
      { timeout: 10_000 },
    );
  });

  it("does not bring a run back that was already given up", async () => {
    const started = await start();
    await listingAsked(1);
    await pool.query("UPDATE kit_fetch_run SET state = 'failed', error = $1, finished_at = now()", [
      INTERRUPTED,
    ]);
    await reply(fetched);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(await latest()).toMatchObject({
      id: started.body.id,
      state: "failed",
      error: INTERRUPTED,
    });
  });

  it.each(["GET", "POST"] as const)("needs Staff to %s a run", async (method) => {
    expect((await call(method, url(), null)).status).toBe(401);
    expect((await call(method, url(), collector)).status).toBe(403);
    expect(asked).toHaveLength(0);
  });
});

describe("The listing client", () => {
  it("gives up after its time limit, also while the answer trickles in", async () => {
    const trickle = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      const timer = setInterval(() => response.write(" "), 20);
      response.on("close", () => clearInterval(timer));
    });
    await new Promise<void>((resolve) => trickle.listen(0, "127.0.0.1", resolve));
    // SAFETY: a TCP server that listens has an AddressInfo.
    const { port } = trickle.address() as AddressInfo;
    try {
      const client = createHttpFkListingIngestClient({
        env: { FKAPI_BASE_URL: `http://127.0.0.1:${port}`, FK_LISTING_INGEST_TOKEN: "secret" },
        timeoutMs: 300,
      });
      await expect(
        client.ingestClubSeason({ clubTransfermarktId: "190", seasonLabel: "2010/11" }),
      ).rejects.toMatchObject({ message: TIMEOUT_MESSAGE, status: 504 });
    } finally {
      trickle.closeAllConnections();
      await new Promise((resolve) => trickle.close(resolve));
    }
  });
});

describe("The API's HTTP server", () => {
  it("has Node's default time limits", async () => {
    const defaults = createServer();
    const moduleRef = await Test.createTestingModule({}).compile();
    const app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(apiServerOptions),
    );
    await app.listen(0, "127.0.0.1");
    try {
      const server: Server = app.getHttpServer();
      expect(server.requestTimeout).toBe(defaults.requestTimeout);
      expect(server.headersTimeout).toBe(defaults.headersTimeout);
    } finally {
      await app.close();
    }
  });
});

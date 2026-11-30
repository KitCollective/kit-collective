import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectionDiscoverHomeSchema,
  collectionJerseysSchema,
  collectionSaveResponseSchema,
  identityPrefsSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  league,
  resetDatabase,
  season,
  teamSeason,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

// 8×8 JPEG so the save path and the derivative worker accept it.
const JPEG_BASE64 =
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKpgA//Z";

/** The request bodies this suite sends. */
type CallPayload = {
  [field: string]: string | number | boolean | { [photoField: string]: string }[];
};

describe("Privacy choices, data and export", () => {
  let app: NestFastifyApplication;
  let fixture: { clubId: string; otherClubId: string; seasonId: string };
  let counter = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-not-for-production";
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    fixture = await insertFixture();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await clearAuthThrottleHits();
  });

  async function insertFixture() {
    const { db, pool } = createDb(DATABASE_URL);
    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const [superliga] = await db
      .insert(league)
      .values({ countryId: dk!.id })
      .returning({ id: league.id });
    const [fck] = await db
      .insert(club)
      .values({ countryId: dk!.id, kind: "club" })
      .returning({ id: club.id });
    const [agf] = await db
      .insert(club)
      .values({ countryId: dk!.id, kind: "club" })
      .returning({ id: club.id });
    const [year] = await db
      .insert(season)
      .values({
        leagueId: superliga!.id,
        label: "2023/24",
        startsOn: "2023-07-01",
        endsOn: "2024-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    await db.insert(teamSeason).values([
      { clubId: fck!.id, seasonId: year!.id },
      { clubId: agf!.id, seasonId: year!.id },
    ]);
    const names = [
      ["country", dk!.id, "Danmark"],
      ["league", superliga!.id, "Superligaen"],
      ["club", fck!.id, "F.C. København"],
      ["club", agf!.id, "AGF"],
    ] as const;
    await db.insert(catalogLabel).values(
      names.map(([entityType, entityId, text]) => ({
        entityType,
        entityId,
        text,
        locale: "da" as const,
        kind: "label" as const,
        source: "seed" as const,
      })),
    );
    await pool.end();
    return { clubId: fck!.id, otherClubId: agf!.id, seasonId: year!.id };
  }

  async function register() {
    counter += 1;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email: `privacy${counter}@example.com`, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  type Session = Awaited<ReturnType<typeof register>>;

  function call(
    method: "GET" | "POST" | "PATCH",
    url: string,
    session: Session | null,
    payload?: CallPayload,
  ) {
    return app.inject({
      method,
      url,
      headers: {
        "accept-language": "da",
        ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}),
      },
      ...(payload ? { payload } : {}),
    });
  }

  async function save(session: Session, clubId = fixture.clubId) {
    const response = await call("POST", "/v1/collection/jerseys/save", session, {
      clubId,
      seasonId: fixture.seasonId,
      type: "home",
      size: "m",
      condition: 7,
      photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionSaveResponseSchema.parse(JSON.parse(response.body)).jersey;
  }

  async function setPrefs(session: Session, update: Record<string, boolean>) {
    const response = await call("PATCH", "/v1/identity/prefs", session, update);
    expect(response.statusCode).toBe(200);
    return identityPrefsSchema.parse(JSON.parse(response.body));
  }

  async function ownJerseys(session: Session) {
    const response = await call("GET", "/v1/collection/jerseys", session);
    return collectionJerseysSchema.parse(JSON.parse(response.body)).jerseys;
  }

  async function recentlySeen(session: Session) {
    const response = await call("GET", "/v1/collection/discover/home", session);
    expect(response.statusCode).toBe(200);
    const home = collectionDiscoverHomeSchema.parse(JSON.parse(response.body));
    return (home.recentlySeen ?? []).map((jersey) => jersey.id);
  }

  async function view(session: Session, jerseyId: string) {
    const response = await call("GET", `/v1/collection/jerseys/${jerseyId}/peer`, session);
    expect(response.statusCode).toBe(200);
  }

  describe("New jerseys are private", () => {
    it("is off until chosen, and then hides each jersey saved afterwards", async () => {
      const owner = await register();
      const before = await save(owner);

      const prefs = await setPrefs(owner, { newJerseysPrivate: true });
      const after = await save(owner);

      expect(prefs.newJerseysPrivate).toBe(true);
      const byId = new Map((await ownJerseys(owner)).map((jersey) => [jersey.id, jersey.private]));
      expect(byId.get(before.id)).toBe(false);
      expect(byId.get(after.id)).toBe(true);
      expect(after.private).toBe(true);
    });
  });

  describe("Remember what I have seen", () => {
    it("lists the jerseys of others that were opened, the latest first", async () => {
      const owner = await register();
      const viewer = await register();
      const first = await save(owner);
      const second = await save(owner);

      await view(viewer, first.id);
      await view(viewer, second.id);
      expect(await recentlySeen(viewer)).toEqual([second.id, first.id]);

      await view(viewer, first.id);
      expect(await recentlySeen(viewer)).toEqual([first.id, second.id]);
    });

    it("drops a jersey that has since been made private", async () => {
      const owner = await register();
      const viewer = await register();
      const shown = await save(owner);
      const hidden = await save(owner);
      await view(viewer, shown.id);
      await view(viewer, hidden.id);

      await call("PATCH", `/v1/collection/jerseys/${hidden.id}/private`, owner, { private: true });

      expect(await recentlySeen(viewer)).toEqual([shown.id]);
    });

    it("deletes the list when turned off, and records nothing while off", async () => {
      const owner = await register();
      const viewer = await register();
      const jersey = await save(owner);
      await view(viewer, jersey.id);

      await setPrefs(viewer, { privacyRecentlySeen: false });
      expect(await recentlySeen(viewer)).toEqual([]);
      await view(viewer, jersey.id);

      await setPrefs(viewer, { privacyRecentlySeen: true });
      expect(await recentlySeen(viewer)).toEqual([]);
    });
  });

  describe("Suggestions from my collection", () => {
    it("tells Search whether it may order by the requester's own collection", async () => {
      const owner = await register();
      await save(await register());
      const home = async () =>
        collectionDiscoverHomeSchema.parse(
          JSON.parse((await call("GET", "/v1/collection/discover/home", owner)).body),
        );

      expect((await home()).personalised).toBe(true);
      await setPrefs(owner, { privacyPersonalised: false });
      expect((await home()).personalised).toBe(false);
    });

    it("puts jerseys from the requester's own clubs first, until turned off", async () => {
      const requester = await register();
      const peer = await register();
      await save(requester);
      const sameClub = await save(peer);
      const otherClub = await save(peer, fixture.otherClubId);
      for (const jersey of [sameClub, otherClub]) {
        await call("PATCH", `/v1/collection/jerseys/${jersey.id}/bidding`, peer, {
          biddingEnabled: true,
        });
      }
      const openForBid = async () => {
        const response = await call("GET", "/v1/collection/discover/home", requester);
        const home = collectionDiscoverHomeSchema.parse(JSON.parse(response.body));
        return (home.openForBid ?? [])
          .map((jersey) => jersey.id)
          .filter((id) => id === sameClub.id || id === otherClub.id);
      };

      expect(await openForBid()).toEqual([sameClub.id, otherClub.id]);
      await setPrefs(requester, { privacyPersonalised: false });
      expect(await openForBid()).toEqual([otherClub.id, sameClub.id]);
    });
  });

  describe("Collection export", () => {
    it("holds the Collector's own jerseys only, as a spreadsheet", async () => {
      const owner = await register();
      const other = await register();
      await save(owner);
      await save(owner);
      await save(other);

      const response = await call("GET", "/v1/collection/export?format=csv", owner);

      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("text/csv");
      expect(response.headers["content-disposition"]).toContain(".csv");
      const lines = response.body.replace(/^﻿/, "").trim().split("\r\n");
      expect(lines).toHaveLength(3);
      expect(lines[0]).toContain("Hold;Sæson;Type");
      expect(lines[1]).toContain("F.C. København;2023/24;Hjemme");
    });

    it("draws one photo per own jersey in the PDF and none of anyone else's", async () => {
      const owner = await register();
      const other = await register();
      await save(owner);
      await save(owner);
      await save(other);
      await save(other);
      await save(other);

      const response = await call("GET", "/v1/collection/export?format=pdf", owner);

      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
      const bytes = response.rawPayload.toString("latin1");
      expect(bytes.startsWith("%PDF-")).toBe(true);
      expect(bytes.match(/\/Subtype \/Image/g)).toHaveLength(2);
    });

    it("refuses an unknown format and a request without a session", async () => {
      const owner = await register();

      const unknown = await call("GET", "/v1/collection/export?format=docx", owner);
      const anonymous = await call("GET", "/v1/collection/export?format=csv", null);

      expect(unknown.statusCode).toBe(400);
      expect(anonymous.statusCode).toBe(401);
    });
  });
});

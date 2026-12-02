import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminStaffAuditListSchema,
  collectionFavoritesSchema,
  collectionJerseysSchema,
  collectionReportConversationResponseSchema,
  collectionSaveResponseSchema,
  identitySessionSchema,
  wishlistMatchPreviewSchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  entitlement,
  league,
  resetDatabase,
  season,
  teamSeason,
  user,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { trackMatching } from "./helpers/matching.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);
const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAUGB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

type Account = { id: string; email: string; token: string };

/** The jersey ids of any list answer; the rest of each row is not this test's concern. */
function jerseyIds(body: unknown): string[] {
  if (typeof body !== "object" || body === null || !("jerseys" in body)) {
    return [];
  }
  const { jerseys } = body;
  if (!Array.isArray(jerseys)) {
    return [];
  }
  return jerseys.flatMap((row: unknown) =>
    typeof row === "object" && row !== null && "id" in row && typeof row.id === "string"
      ? [row.id]
      : [],
  );
}

/** The Conversation a sent message landed in. */
function conversationIdOf(body: unknown): string {
  if (
    typeof body === "object" &&
    body !== null &&
    "conversationId" in body &&
    typeof body.conversationId === "string"
  ) {
    return body.conversationId;
  }
  throw new Error("The answer names no Conversation");
}
type Jersey = { id: string; photoId: string };

describe("Hidden by Staff", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let owner: Account;
  let viewer: Account;
  let clubId: string;
  let seasonId: string;
  let counter = 0;
  let matchingDone: () => Promise<void>;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  const as = (account: Account) => ({ authorization: `Bearer ${account.token}` });

  /** A public jersey with bids open, as a Collector saves and opens it in the app. */
  async function openJersey(of: Account = owner): Promise<Jersey> {
    counter += 1;
    const saved = await app.inject({
      method: "POST",
      url: "/v1/collection/jerseys/save",
      headers: { ...as(of), "accept-language": "da" },
      payload: {
        clubId,
        seasonId,
        type: "home",
        size: counter % 2 === 0 ? "m" : "l",
        condition: 7,
        photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
      },
    });
    expect(saved.statusCode, saved.body).toBe(201);
    const jersey = collectionSaveResponseSchema.parse(JSON.parse(saved.body)).jersey;
    const opened = await app.inject({
      method: "PATCH",
      url: `/v1/collection/jerseys/${jersey.id}/bidding`,
      headers: as(of),
      payload: { biddingEnabled: true },
    });
    expect(opened.statusCode, opened.body).toBe(200);
    const photoId = jersey.photos[0]?.id ?? "";
    return { id: jersey.id, photoId };
  }

  function staffAction(jersey: string, action: "hide" | "restore", payload: unknown, who = staff) {
    return app.inject({
      method: "POST",
      url: `/v1/admin/collectors/${owner.id}/jerseys/${jersey}/${action}`,
      headers: { ...as(who), "content-type": "application/json" },
      payload: JSON.stringify(payload),
    });
  }

  async function hide(jersey: string) {
    const response = await staffAction(jersey, "hide", { reason: "Photos from a shop" });
    expect(response.statusCode, response.body).toBe(200);
  }

  async function restore(jersey: string) {
    const response = await staffAction(jersey, "restore", { reason: "Owner sent own photos" });
    expect(response.statusCode, response.body).toBe(200);
  }

  async function get(url: string, who: Account = viewer) {
    return app.inject({ method: "GET", url, headers: { ...as(who), "accept-language": "da" } });
  }

  async function idsIn(url: string, pick: (body: unknown) => string[], who: Account = viewer) {
    const response = await get(url, who);
    expect(response.statusCode, response.body).toBe(200);
    return pick(JSON.parse(response.body));
  }

  const jerseysOf = (body: unknown) => jerseyIds(body);

  async function audit() {
    const response = await get("/v1/admin/audit", staff);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    matchingDone = trackMatching(app);

    staff = await register("hide-staff@example.com");
    owner = await register("hide-owner@example.com");
    viewer = await register("hide-viewer@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    await db
      .insert(entitlement)
      .values({ userId: viewer.id, source: "comp", expires: new Date(Date.now() + 86_400_000) });

    const [dk] = await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id });
    const [lg] = await db
      .insert(league)
      .values({ countryId: dk?.id ?? "" })
      .returning({ id: league.id });
    const [cl] = await db
      .insert(club)
      .values({ countryId: dk?.id ?? "", kind: "club" })
      .returning({ id: club.id });
    const [se] = await db
      .insert(season)
      .values({
        leagueId: lg?.id ?? "",
        label: "2023/24",
        startsOn: "2023-07-01",
        endsOn: "2024-06-30",
        calendarKind: "split_year",
      })
      .returning({ id: season.id });
    clubId = cl?.id ?? "";
    seasonId = se?.id ?? "";
    await db.insert(teamSeason).values({ clubId, seasonId });
    await db.insert(catalogLabel).values([
      {
        entityType: "country",
        entityId: dk?.id ?? "",
        locale: "da",
        kind: "label",
        text: "Danmark",
        source: "seed",
      },
      {
        entityType: "league",
        entityId: lg?.id ?? "",
        locale: "da",
        kind: "label",
        text: "Superligaen",
        source: "seed",
      },
      {
        entityType: "club",
        entityId: clubId,
        locale: "da",
        kind: "label",
        text: "F.C. København",
        source: "seed",
      },
    ]);
  });

  beforeEach(async () => {
    await pool.query("ALTER TABLE staff_audit DISABLE TRIGGER USER");
    await pool.query("DELETE FROM staff_audit");
    await pool.query("ALTER TABLE staff_audit ENABLE TRIGGER USER");
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe("the Staff routes", () => {
    it("refuse without a session, for a Collector, a bad body and an unknown jersey", async () => {
      const jersey = await openJersey();
      const anonymous = await app.inject({
        method: "POST",
        url: `/v1/admin/collectors/${owner.id}/jerseys/${jersey.id}/hide`,
        payload: { reason: "x" },
      });
      expect(anonymous.statusCode).toBe(401);
      expect((await staffAction(jersey.id, "hide", { reason: "x" }, viewer)).statusCode).toBe(403);
      for (const body of [{}, { reason: " " }, { reason: "x".repeat(501) }]) {
        expect((await staffAction(jersey.id, "hide", body)).statusCode).toBe(400);
      }
      expect(
        (await staffAction("550e8400-e29b-41d4-a716-446655440099", "hide", { reason: "x" }))
          .statusCode,
      ).toBe(404);
      expect(await audit()).toEqual([]);
    });

    it("record hide and restore with the reason, and refuse doing either twice", async () => {
      const jersey = await openJersey();

      await hide(jersey.id);
      expect((await staffAction(jersey.id, "hide", { reason: "Again" })).statusCode).toBe(409);
      await restore(jersey.id);
      expect((await staffAction(jersey.id, "restore", { reason: "Again" })).statusCode).toBe(409);

      const records = await audit();
      expect(records.map((record) => [record.action, record.reason])).toEqual([
        ["user_jersey.restored", "Owner sent own photos"],
        ["user_jersey.hidden", "Photos from a shop"],
      ]);
      expect(records[1]).toMatchObject({
        target: { type: "user_jersey", id: jersey.id },
        before: { hidden: false },
        after: { hidden: true },
      });
    });

    it("show the state on the Admin jersey drill", async () => {
      const jersey = await openJersey();
      await hide(jersey.id);

      const drill = await get(`/v1/admin/collectors/${owner.id}/jerseys/${jersey.id}`, staff);

      expect(JSON.parse(drill.body).hiddenByStaff).toMatchObject({
        by: { id: staff.id, email: staff.email },
      });
      await restore(jersey.id);
      const after = await get(`/v1/admin/collectors/${owner.id}/jerseys/${jersey.id}`, staff);
      expect(JSON.parse(after.body).hiddenByStaff).toBeNull();
    });
  });

  describe("other Collectors no longer see a hidden jersey", () => {
    it("in Search", async () => {
      const jersey = await openJersey();
      const search = () => idsIn("/v1/collection/discover/jerseys", jerseysOf);
      expect(await search()).toContain(jersey.id);

      await hide(jersey.id);
      expect(await search()).not.toContain(jersey.id);
      await restore(jersey.id);
      expect(await search()).toContain(jersey.id);
    });

    it("on the Peer profile", async () => {
      const jersey = await openJersey();
      const peer = () => idsIn(`/v1/collection/peers/${owner.id}/jerseys`, jerseysOf);

      await hide(jersey.id);
      expect(await peer()).not.toContain(jersey.id);
      await restore(jersey.id);
      expect(await peer()).toContain(jersey.id);
    });

    it("on the UserJersey detail and its photo", async () => {
      const jersey = await openJersey();
      await hide(jersey.id);

      expect((await get(`/v1/collection/jerseys/${jersey.id}/peer`)).statusCode).toBe(404);
      expect((await get(`/v1/collection/photos/${jersey.photoId}`)).statusCode).toBe(404);
      expect((await get(`/v1/collection/photos/${jersey.photoId}`, owner)).statusCode).toBe(200);
    });

    it("in their Favorites", async () => {
      const jersey = await openJersey();
      const favorite = await app.inject({
        method: "POST",
        url: "/v1/collection/favorites",
        headers: as(viewer),
        payload: { userJerseyId: jersey.id },
      });
      expect(favorite.statusCode).toBe(201);
      const favorites = () =>
        idsIn("/v1/collection/favorites", (body) =>
          collectionFavoritesSchema.parse(body).favorites.map((row) => row.userJerseyId),
        );
      expect(await favorites()).toContain(jersey.id);

      await hide(jersey.id);
      expect(await favorites()).not.toContain(jersey.id);
    });

    it("as a Wishlist match", async () => {
      const jersey = await openJersey();
      const preview = async () => {
        const response = await app.inject({
          method: "POST",
          url: "/v1/wishlist/matches/preview",
          headers: as(viewer),
          payload: { clubId },
        });
        expect(response.statusCode, response.body).toBe(200);
        return wishlistMatchPreviewSchema
          .parse(JSON.parse(response.body))
          .matches.map((match) => match.jerseyId);
      };
      expect(await preview()).toContain(jersey.id);

      await hide(jersey.id);
      expect(await preview()).not.toContain(jersey.id);
    });

    it("and cannot bid on it", async () => {
      const jersey = await openJersey();
      await hide(jersey.id);

      const bid = await app.inject({
        method: "POST",
        url: `/v1/collection/jerseys/${jersey.id}/bids`,
        headers: as(viewer),
        payload: { amountDkk: 350 },
      });
      expect(bid.statusCode).toBe(404);
    });

    it("and cannot name it in a report", async () => {
      const jersey = await openJersey();
      await hide(jersey.id);

      const report = await app.inject({
        method: "POST",
        url: `/v1/moderation/peers/${owner.id}/report`,
        headers: as(viewer),
        payload: { userJerseyId: jersey.id },
      });
      expect(report.statusCode).toBe(400);
    });
  });

  describe("every other place another Collector reads jerseys", () => {
    /** The answer mentions the jersey before Staff hides it, and not after. */
    async function vanishes(url: string, jersey: Jersey, who: Account = viewer) {
      const before = await get(url, who);
      expect(before.statusCode, before.body).toBe(200);
      expect(before.body).toContain(jersey.id);
      await hide(jersey.id);
      const after = await get(url, who);
      expect(after.statusCode, after.body).toBe(200);
      expect(after.body).not.toContain(jersey.id);
      await restore(jersey.id);
    }

    it("on the Search home", async () => {
      await vanishes("/v1/collection/discover/home", await openJersey());
    });

    it("in the public showcase and its photo", async () => {
      const jersey = await openJersey();
      await vanishes("/v1/collection/showcase/jerseys", jersey);
      await hide(jersey.id);
      const photo = await app.inject({
        method: "GET",
        url: `/v1/collection/showcase/photos/${jersey.photoId}`,
      });
      expect(photo.statusCode).toBe(404);
      await restore(jersey.id);
    });

    it("on a club in Search", async () => {
      await vanishes(`/v1/collection/discover/clubs/${clubId}`, await openJersey());
    });

    it("in Search suggestions", async () => {
      await vanishes(
        `/v1/collection/discover/typeahead?q=${encodeURIComponent("København")}`,
        await openJersey(),
      );
    });

    /** A number the answer carries under `key`, wherever it sits. */
    function numberAt(body: string, key: string): number {
      const found = body.match(new RegExp(`"${key}":(\\d+)`));
      if (!found?.[1]) {
        throw new Error(`No ${key} in ${body}`);
      }
      return Number(found[1]);
    }

    it("in the owner's jersey count on another jersey's detail", async () => {
      const hidden = await openJersey();
      const shown = await openJersey();
      const count = async () =>
        numberAt((await get(`/v1/collection/jerseys/${shown.id}/peer`)).body, "ownerJerseyCount");
      const before = await count();

      await hide(hidden.id);
      expect(await count()).toBe(before - 1);
      await restore(hidden.id);
    });

    it("in the owner's jersey count on a Conversation", async () => {
      const jersey = await openJersey();
      const count = async () =>
        numberAt((await get(`/v1/collection/peers/${owner.id}/conversation`)).body, "jerseyCount");
      const before = await count();

      await hide(jersey.id);
      expect(await count()).toBe(before - 1);
      await restore(jersey.id);
    });

    it("in a message about the jersey, and cannot start a new one about it", async () => {
      const jersey = await openJersey();
      const sent = await app.inject({
        method: "POST",
        url: `/v1/collection/peers/${owner.id}/messages`,
        headers: as(viewer),
        payload: { text: "Is it for sale?", userJerseyId: jersey.id },
      });
      expect(sent.statusCode, sent.body).toBe(201);
      const conversationId = conversationIdOf(JSON.parse(sent.body));

      await vanishes(`/v1/collection/conversations/${conversationId}`, jersey);
      await hide(jersey.id);
      const again = await app.inject({
        method: "POST",
        url: `/v1/collection/peers/${owner.id}/messages`,
        headers: as(viewer),
        payload: { text: "Still there?", userJerseyId: jersey.id },
      });
      expect(again.statusCode).toBeGreaterThanOrEqual(400);
      expect(again.statusCode).toBeLessThan(500);
      await restore(jersey.id);
    });

    it("in a saved wish's Matches", async () => {
      const jersey = await openJersey();
      const wish = await app.inject({
        method: "POST",
        url: "/v1/wishlist/entries",
        headers: as(viewer),
        payload: { clubId },
      });
      expect(wish.statusCode, wish.body).toBe(201);
      await matchingDone();
      // The list shows ten Matches; the count is the whole of them.
      const count = async () => numberAt((await get("/v1/wishlist/entries")).body, "matchCount");
      const before = await count();

      await hide(jersey.id);
      expect(await count()).toBe(before - 1);
      await restore(jersey.id);
      expect(await count()).toBe(before);
    });

    it("and a hidden jersey the owner changes makes no new Match for a wish", async () => {
      const wish = await app.inject({
        method: "POST",
        url: "/v1/wishlist/entries",
        headers: as(viewer),
        payload: { clubId },
      });
      expect(wish.statusCode, wish.body).toBe(201);
      const jersey = await openJersey();
      await matchingDone();
      await pool.query("DELETE FROM wishlist_match WHERE user_jersey_id = $1", [jersey.id]);
      await hide(jersey.id);

      for (const biddingEnabled of [false, true]) {
        const toggled = await app.inject({
          method: "PATCH",
          url: `/v1/collection/jerseys/${jersey.id}/bidding`,
          headers: as(owner),
          payload: { biddingEnabled },
        });
        expect(toggled.statusCode).toBe(200);
      }
      await matchingDone();

      const { rows } = await pool.query("SELECT 1 FROM wishlist_match WHERE user_jersey_id = $1", [
        jersey.id,
      ]);
      expect(rows).toEqual([]);
    });

    it("on Staff's report drill, among the jerseys other Collectors can see", async () => {
      const jersey = await openJersey();
      const report = await app.inject({
        method: "POST",
        url: `/v1/moderation/peers/${owner.id}/report`,
        headers: as(viewer),
        payload: { reason: "Check" },
      });
      const { reportId } = collectionReportConversationResponseSchema.parse(
        JSON.parse(report.body),
      );
      await vanishes(`/v1/admin/reports/${reportId}`, jersey, staff);
    });
  });

  describe("the owner", () => {
    it("is told on their own jersey that Staff hid it, and no one else is", async () => {
      const jersey = await openJersey();
      const ownFlag = async () => {
        const response = await get("/v1/collection/jerseys", owner);
        const own = collectionJerseysSchema
          .parse(JSON.parse(response.body))
          .jerseys.find((row) => row.id === jersey.id);
        return own?.hiddenByStaff;
      };
      expect(await ownFlag()).toBe(false);

      await hide(jersey.id);
      expect(await ownFlag()).toBe(true);
      const asPeer = await get(`/v1/collection/peers/${owner.id}/jerseys`);
      expect(asPeer.body).not.toContain("hiddenByStaff");
      await restore(jersey.id);
      expect(await ownFlag()).toBe(false);
    });

    it("keeps it hidden from others when the owner changes its visibility", async () => {
      const jersey = await openJersey();
      await hide(jersey.id);

      for (const visibility of ["private", "visible", "open_for_bids"]) {
        const changed = await app.inject({
          method: "PATCH",
          url: `/v1/collection/jerseys/${jersey.id}/visibility`,
          headers: as(owner),
          payload: { visibility },
        });
        expect(changed.statusCode, changed.body).toBe(200);
      }

      expect((await get(`/v1/collection/jerseys/${jersey.id}/peer`)).statusCode).toBe(404);
      await restore(jersey.id);
    });

    it("still sees the jersey, and its Jersey visibility does not change", async () => {
      const jersey = await openJersey();
      const before = await pool.query(
        "SELECT private, bidding_enabled FROM user_jersey WHERE id = $1",
        [jersey.id],
      );

      await hide(jersey.id);

      expect(await idsIn("/v1/collection/jerseys", jerseysOf, owner)).toContain(jersey.id);
      const after = await pool.query(
        "SELECT private, bidding_enabled FROM user_jersey WHERE id = $1",
        [jersey.id],
      );
      expect(after.rows).toEqual(before.rows);
    });
  });
});

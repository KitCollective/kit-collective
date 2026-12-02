import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adminStaffAuditListSchema, identitySessionSchema } from "@kit/api-contract";
import {
  authThrottleHit,
  catalogLabel,
  club,
  conversation,
  conversationMessage,
  country,
  createDb,
  league,
  resetDatabase,
  season,
  teamSeason,
  user,
  userJersey,
  userJerseyPhoto,
} from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADMIN_OBJECT_STORE } from "../dist/admin/admin-catalog.service.js";
import { AppModule } from "../dist/app.module.js";
import { OBJECT_STORE } from "../dist/collection/collection.service.js";
import { createMemoryObjectStore } from "../dist/collection/object-store.js";
import type { OutboundMail } from "../dist/notify/mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";
import { recordedMails, resetRecordedMails } from "../dist/notify/recording-mailer.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

/** The one row an insert returned. */
function first<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) {
    throw new Error("expected one inserted row");
  }
  return row;
}

const objectStore = createMemoryObjectStore();
const mailer = {
  failing: false,
  async send(mail: OutboundMail) {
    if (mailer.failing) {
      throw new Error("ses is down");
    }
    recordedMails.push(mail);
  },
};
const store = {
  failing: false,
  ...objectStore,
  deleteObject: async (key: string) => {
    if (store.failing) {
      throw new Error("simulated object-store failure");
    }
    return objectStore.deleteObject(key);
  },
};

describe("Admin take-down: jersey taken down mail (12)", () => {
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let adminToken: string;
  let staffId: string;
  let fixture: { clubId: string; seasonId: string };
  let counter = 0;

  async function register(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return identitySessionSchema.parse(JSON.parse(response.body));
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.EMAIL_SUPPORT_ADDRESS = "hjaelp@example.test";
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_OBJECT_STORE)
      .useValue(store)
      .overrideProvider(OBJECT_STORE)
      .useValue(store)
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    ({ db, pool } = createDb(DATABASE_URL));
    const dk = first(
      await db.insert(country).values({ iso3166: "DK" }).returning({ id: country.id }),
    );
    const lg = first(
      await db.insert(league).values({ countryId: dk.id }).returning({ id: league.id }),
    );
    const fc = first(
      await db.insert(club).values({ countryId: dk.id, kind: "club" }).returning({ id: club.id }),
    );
    await db.insert(catalogLabel).values({
      entityType: "club",
      entityId: fc.id,
      locale: "en",
      kind: "label",
      text: "FC Copenhagen",
      source: "seed",
    });
    const sn = first(
      await db
        .insert(season)
        .values({
          leagueId: lg.id,
          label: "2024/25",
          startsOn: "2024-07-01",
          endsOn: "2025-06-30",
          calendarKind: "split_year",
        })
        .returning({ id: season.id }),
    );
    await db.insert(teamSeason).values({ clubId: fc.id, seasonId: sn.id });
    fixture = { clubId: fc.id, seasonId: sn.id };

    staffId = (await register("takedown-staff@example.com")).user.id;
    await db
      .update(user)
      .set({ role: "admin" })
      .where(eq(user.email, "takedown-staff@example.com"));
    const login = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email: "takedown-staff@example.com", password: "password123" },
    });
    adminToken = identitySessionSchema.parse(JSON.parse(login.body)).accessToken;
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  beforeEach(async () => {
    store.failing = false;
    mailer.failing = false;
    // Every test registers people from the same address.
    await db.delete(authThrottleHit);
  });

  /** An owner with one jersey and one stored photo. */
  async function ownerWithJersey() {
    counter += 1;
    const email = `takedown-owner-${counter}@example.com`;
    const owner = await register(email);
    const jersey = first(
      await db
        .insert(userJersey)
        .values({
          userId: owner.user.id,
          clubId: fixture.clubId,
          seasonId: fixture.seasonId,
          type: "away",
          size: "m",
          condition: 7,
        })
        .returning({ id: userJersey.id }),
    );
    const photoId = crypto.randomUUID();
    const key = `user/${owner.user.id}/${jersey.id}/${photoId}.jpg`;
    await objectStore.putObject(key, Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]));
    await db.insert(userJerseyPhoto).values({
      id: photoId,
      userJerseyId: jersey.id,
      objectKey: key,
      role: "front",
      source: "camera",
      ocrStatus: "none",
    });
    resetRecordedMails();
    return { email, userId: owner.user.id, jerseyId: jersey.id };
  }

  function takeDown(
    owner: { userId: string; jerseyId: string },
    body: unknown = { reason: "Regelbrud" },
  ) {
    return app.inject({
      method: "DELETE",
      url: `/v1/admin/collectors/${owner.userId}/jerseys/${owner.jerseyId}`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      payload: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function records(ownerId: string) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit?targetId=${ownerId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(response.statusCode, response.body).toBe(200);
    return adminStaffAuditListSchema.parse(JSON.parse(response.body)).rows;
  }

  async function jerseyRows(jerseyId: string) {
    return db.select({ id: userJersey.id }).from(userJersey).where(eq(userJersey.id, jerseyId));
  }

  it("mails the owner the club, type · season and the reason the operator gave", async () => {
    const owner = await ownerWithJersey();

    const response = await takeDown(owner, { reason: "Billedet viser en anden persons ansigt" });

    expect(response.statusCode).toBe(204);
    expect(await jerseyRows(owner.jerseyId)).toHaveLength(0);
    expect(recordedMails).toHaveLength(1);
    const mail = recordedMails[0];
    expect(mail?.to).toBe(owner.email);
    expect(mail?.subject).toBe("Din trøje er fjernet");
    for (const fact of [
      "FC Copenhagen",
      "Ude · 2024/25",
      "Årsag",
      "Billedet viser en anden persons ansigt",
    ]) {
      expect(mail?.text).toContain(fact);
    }
    // The footer prints the support address in every mail; the Note must name it above the footer.
    const aboveFooter = mail?.text.slice(0, mail.text.lastIndexOf("\n\n"));
    expect(aboveFooter).toContain("hjaelp@example.test");
  });

  it.each([
    ["no body", undefined],
    ["no reason", {}],
    ["only spaces", { reason: "   " }],
    ["a reason over 500 characters", { reason: "x".repeat(501) }],
  ])("refuses a Take-down with %s, and takes nothing down", async (_case, body) => {
    const owner = await ownerWithJersey();

    const response = await app.inject({
      method: "DELETE",
      url: `/v1/admin/collectors/${owner.userId}/jerseys/${owner.jerseyId}`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      payload: body === undefined ? undefined : JSON.stringify(body),
    });

    expect(response.statusCode).toBe(400);
    expect(await jerseyRows(owner.jerseyId)).toHaveLength(1);
    expect(recordedMails).toHaveLength(0);
    expect(await records(owner.userId)).toEqual([]);
  });

  it("sends the mail whatever the owner's e-mail switches say", async () => {
    const owner = await ownerWithJersey();
    const login = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email: owner.email, password: "password123" },
    });
    const token = identitySessionSchema.parse(JSON.parse(login.body)).accessToken;
    await app.inject({
      method: "PATCH",
      url: "/v1/identity/notification-prefs",
      headers: { authorization: `Bearer ${token}` },
      payload: { email: { bids: false, messages: false, wishMatches: false } },
    });

    await takeDown(owner, { reason: "Regelbrud" });

    expect(recordedMails.map((mail) => mail.subject)).toEqual(["Din trøje er fjernet"]);
  });

  it("answers 400 to a reason that is not text, and takes nothing down", async () => {
    const owner = await ownerWithJersey();

    const response = await takeDown(owner, { reason: 42 });

    expect(response.statusCode).toBe(400);
    expect(await jerseyRows(owner.jerseyId)).toHaveLength(1);
    expect(recordedMails).toHaveLength(0);
  });

  it("sends nothing for a jersey that does not exist", async () => {
    const owner = await ownerWithJersey();

    const response = await takeDown({ userId: owner.userId, jerseyId: crypto.randomUUID() });

    expect(response.statusCode).toBe(404);
    expect(recordedMails).toHaveLength(0);
  });

  it("sends nothing when the photo delete fails and the jersey stays", async () => {
    const owner = await ownerWithJersey();
    store.failing = true;

    const response = await takeDown(owner, { reason: "Regelbrud" });

    expect(response.statusCode).toBe(500);
    expect(await jerseyRows(owner.jerseyId)).toHaveLength(1);
    expect(recordedMails).toHaveLength(0);
  });

  it("still answers 204 and removes the jersey when the mailer throws", async () => {
    const owner = await ownerWithJersey();
    mailer.failing = true;

    const response = await takeDown(owner, { reason: "Regelbrud" });

    expect(response.statusCode).toBe(204);
    expect(await jerseyRows(owner.jerseyId)).toHaveLength(0);
  });

  /** Two bidders on one jersey: one Bud still pending, one the owner already answered. */
  async function withBuds(owner: { userId: string; jerseyId: string }) {
    const sendBud = async (status: "pending" | "declined") => {
      counter += 1;
      const email = `takedown-bidder-${counter}@example.com`;
      const bidder = await register(email);
      const pair = [owner.userId, bidder.user.id];
      const lower = first(pair.sort());
      const upper = lower === owner.userId ? bidder.user.id : owner.userId;
      const thread = first(
        await db
          .insert(conversation)
          .values({ lowerCollectorId: lower, upperCollectorId: upper })
          .returning({ id: conversation.id }),
      );
      await db.insert(conversationMessage).values({
        conversationId: thread.id,
        senderId: bidder.user.id,
        kind: "bid",
        bidAmountDkk: 500,
        bidStatus: status,
        userJerseyId: owner.jerseyId,
        jerseyClubId: fixture.clubId,
        jerseySeasonId: fixture.seasonId,
        jerseyType: "away",
        jerseySize: "m",
      });
      return email;
    };
    const pending = await sendBud("pending");
    const answered = await sendBud("declined");
    resetRecordedMails();
    return { pending, answered };
  }

  /** The database refuses to delete this jersey, after its photo bytes are already gone. */
  async function refuseRowDelete(jerseyId: string) {
    await pool.query(
      `CREATE FUNCTION refuse_jersey_delete() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'simulated database failure'; END $$`,
    );
    await pool.query(
      `CREATE TRIGGER refuse_jersey_delete BEFORE DELETE ON user_jersey FOR EACH ROW
       WHEN (OLD.id = '${jerseyId}') EXECUTE FUNCTION refuse_jersey_delete()`,
    );
    return () => pool.query("DROP FUNCTION refuse_jersey_delete() CASCADE");
  }

  async function photoBytes(jerseyId: string) {
    const photo = first(
      await db.select().from(userJerseyPhoto).where(eq(userJerseyPhoto.userJerseyId, jerseyId)),
    );
    return objectStore.getObject(photo.objectKey);
  }

  async function ownerDelete(email: string, jerseyId: string) {
    const login = await app.inject({
      method: "POST",
      url: "/v1/identity/login",
      payload: { email, password: "password123" },
    });
    const token = identitySessionSchema.parse(JSON.parse(login.body)).accessToken;
    return app.inject({
      method: "DELETE",
      url: `/v1/collection/jerseys/${jerseyId}`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  it.each(["Take-down", "owner delete"])(
    "keeps rows, photo bytes and pending Buds when the row delete of a %s fails",
    async (path) => {
      const owner = await ownerWithJersey();
      await withBuds(owner);
      const before = await photoBytes(owner.jerseyId);
      const allowRowDelete = await refuseRowDelete(owner.jerseyId);
      try {
        const response =
          path === "Take-down"
            ? await takeDown(owner, { reason: "Regelbrud" })
            : await ownerDelete(owner.email, owner.jerseyId);
        expect(response.statusCode).toBe(500);
      } finally {
        await allowRowDelete();
      }

      expect(await jerseyRows(owner.jerseyId)).toHaveLength(1);
      expect(before).not.toBeNull();
      expect(await photoBytes(owner.jerseyId)).toEqual(before);
      const buds = await db
        .select({ status: conversationMessage.bidStatus })
        .from(conversationMessage)
        .where(eq(conversationMessage.userJerseyId, owner.jerseyId));
      expect(buds.map((bud) => bud.status).sort()).toEqual(["declined", "pending"]);
      expect(recordedMails).toHaveLength(0);
      expect(await records(owner.userId)).toEqual([]);

      expect((await takeDown(owner)).statusCode).toBe(204);
      expect(await jerseyRows(owner.jerseyId)).toHaveLength(0);
    },
  );

  it("tells the bidder of a pending Bud the same as an owner delete, without the reason", async () => {
    const deleted = await ownerWithJersey();
    const deletedBuds = await withBuds(deleted);
    expect((await ownerDelete(deleted.email, deleted.jerseyId)).statusCode).toBe(204);
    const ownerDeleteMail = recordedMails.find((mail) => mail.to === deletedBuds.pending);
    expect(ownerDeleteMail).toBeDefined();

    const owner = await ownerWithJersey();
    const buds = await withBuds(owner);
    expect((await takeDown(owner, { reason: "Billeder fra en butik" })).statusCode).toBe(204);

    expect(recordedMails.map((mail) => mail.to).sort()).toEqual([buds.pending, owner.email].sort());
    const bidderMail = recordedMails.find((mail) => mail.to === buds.pending);
    expect(bidderMail?.subject).toBe(ownerDeleteMail?.subject);
    for (const fact of ["FC Copenhagen", "Ude · 2024/25", "500"]) {
      expect(bidderMail?.text).toContain(fact);
    }
    expect(bidderMail?.text).not.toContain("Billeder fra en butik");
  });

  describe("the Staff audit record", () => {
    it("holds the reason and what the jersey was, with the owner as target", async () => {
      const owner = await ownerWithJersey();

      expect((await takeDown(owner, { reason: "  Billeder fra en butik  " })).statusCode).toBe(204);

      expect(await records(owner.userId)).toEqual([
        {
          id: expect.any(String),
          at: expect.any(String),
          actor: { id: staffId, email: "takedown-staff@example.com" },
          action: "user_jersey.taken_down",
          target: { type: "user", id: owner.userId, label: owner.email },
          before: {
            userJerseyId: owner.jerseyId,
            club: "FC Copenhagen",
            season: "2024/25",
            type: "away",
          },
          after: null,
          reason: "Billeder fra en butik",
        },
      ]);
    });

    it("is not written when the photo delete fails", async () => {
      const owner = await ownerWithJersey();
      store.failing = true;

      expect((await takeDown(owner)).statusCode).toBe(500);
      expect(await records(owner.userId)).toEqual([]);
    });

    it("takes nothing down when the record cannot be written", async () => {
      const owner = await ownerWithJersey();
      const before = await photoBytes(owner.jerseyId);
      await pool.query(
        "ALTER TABLE staff_audit ADD CONSTRAINT refuse_for_test CHECK (false) NOT VALID",
      );
      try {
        expect((await takeDown(owner)).statusCode).toBe(500);
      } finally {
        await pool.query("ALTER TABLE staff_audit DROP CONSTRAINT refuse_for_test");
      }

      expect(await jerseyRows(owner.jerseyId)).toHaveLength(1);
      expect(await photoBytes(owner.jerseyId)).toEqual(before);
      expect(recordedMails).toHaveLength(0);
    });

    it("is not written when the owner deletes the jersey", async () => {
      const owner = await ownerWithJersey();

      expect((await ownerDelete(owner.email, owner.jerseyId)).statusCode).toBe(204);
      expect(await records(owner.userId)).toEqual([]);
    });
  });
});

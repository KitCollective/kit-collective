import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectionSaveResponseSchema,
  identitySessionSchema,
  wishlistEntrySchema,
} from "@kit/api-contract";
import {
  catalogLabel,
  club,
  country,
  createDb,
  kit,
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
import type { OutboundMail } from "../dist/notify/mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";
import { recordedMails, resetRecordedMails } from "../dist/notify/recording-mailer.adapter.js";
import { clearAuthThrottleHits } from "./helpers/auth-throttle.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

/** Matching runs after the request; this is long enough for a mail to have gone if one would. */
const SETTLE_MS = 1_000;
const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const mailer = {
  async send(mail: OutboundMail) {
    recordedMails.push(mail);
  },
};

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

async function startTrial(app: NestFastifyApplication, accessToken: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/billing/trial",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "accept-language": "da",
    },
  });
  expect(response.statusCode).toBe(200);
}

type Fixture = {
  clubId: string;
  seasonId: string;
  clubLabelDa: string;
  seasonLabel: string;
  catalogKitId: string;
};

async function insertFixture(): Promise<Fixture> {
  const { db, pool } = createDb(DATABASE_URL);

  const [insertedCountry] = await db
    .insert(country)
    .values({ iso3166: "DK" })
    .returning({ id: country.id });
  if (!insertedCountry) {
    throw new Error("country insert failed");
  }

  const [insertedLeague] = await db
    .insert(league)
    .values({ countryId: insertedCountry.id })
    .returning({ id: league.id });
  if (!insertedLeague) {
    throw new Error("league insert failed");
  }

  const [insertedClub] = await db
    .insert(club)
    .values({ countryId: insertedCountry.id, kind: "club" })
    .returning({ id: club.id });
  if (!insertedClub) {
    throw new Error("club insert failed");
  }

  const seasonLabel = "2023/24";
  const [insertedSeason] = await db
    .insert(season)
    .values({
      leagueId: insertedLeague.id,
      label: seasonLabel,
      startsOn: "2023-07-01",
      endsOn: "2024-06-30",
      calendarKind: "split_year",
    })
    .returning({ id: season.id });
  if (!insertedSeason) {
    throw new Error("season insert failed");
  }

  await db.insert(teamSeason).values({
    clubId: insertedClub.id,
    seasonId: insertedSeason.id,
  });

  const [insertedKit] = await db
    .insert(kit)
    .values({
      clubId: insertedClub.id,
      seasonId: insertedSeason.id,
      type: "home",
    })
    .returning({ id: kit.id });
  if (!insertedKit) {
    throw new Error("kit insert failed");
  }

  const clubLabelDa = "F.C. København";
  await db.insert(catalogLabel).values([
    {
      entityType: "country",
      entityId: insertedCountry.id,
      locale: "da",
      kind: "label",
      text: "Danmark",
      source: "seed",
    },
    {
      entityType: "league",
      entityId: insertedLeague.id,
      locale: "da",
      kind: "label",
      text: "Superligaen",
      source: "seed",
    },
    {
      entityType: "club",
      entityId: insertedClub.id,
      locale: "da",
      kind: "label",
      text: clubLabelDa,
      source: "seed",
    },
  ]);

  await pool.end();

  return {
    clubId: insertedClub.id,
    seasonId: insertedSeason.id,
    clubLabelDa,
    seasonLabel,
    catalogKitId: insertedKit.id,
  };
}

async function saveJersey(
  app: NestFastifyApplication,
  accessToken: string,
  fixture: Fixture,
  options: { catalogKitId?: string | null; size?: string } = {},
) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/collection/jerseys/save",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "accept-language": "da",
    },
    payload: {
      clubId: fixture.clubId,
      seasonId: fixture.seasonId,
      type: "home",
      size: options.size ?? "m",
      condition: 7,
      catalogKitId: options.catalogKitId,
      photos: [{ role: "front", source: "gallery", contentBase64: JPEG_BASE64 }],
    },
  });

  expect(response.statusCode).toBe(201);
  return collectionSaveResponseSchema.parse(JSON.parse(response.body)).jersey;
}

function auth(accessToken: string) {
  return { authorization: `Bearer ${accessToken}`, "accept-language": "da" };
}

async function createWish(
  app: NestFastifyApplication,
  accessToken: string,
  payload: Record<string, unknown>,
) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/wishlist/entries",
    headers: auth(accessToken),
    payload,
  });
  expect(response.statusCode).toBe(201);
  return wishlistEntrySchema.parse(JSON.parse(response.body));
}

async function setBidding(
  app: NestFastifyApplication,
  accessToken: string,
  jerseyId: string,
  biddingEnabled: boolean,
) {
  const response = await app.inject({
    method: "PATCH",
    url: `/v1/collection/jerseys/${jerseyId}/bidding`,
    headers: { authorization: `Bearer ${accessToken}` },
    payload: { biddingEnabled },
  });
  expect(response.statusCode).toBe(200);
}

describe("Wish match mail (09) /v1", () => {
  let app: NestFastifyApplication;
  let fixture: Fixture;
  let counter = 0;
  const env = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.BETTER_AUTH_URL = "https://api.test";
    process.env.APP_LINK_BASE_URL = "https://app.test";
    delete process.env.R2_ENDPOINT;
    delete process.env.REDIS_URL;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    fixture = await insertFixture();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    process.env = { ...env };
    await app.close();
  });

  beforeEach(async () => {
    resetRecordedMails();
    await clearAuthThrottleHits();
  });

  async function collector(name: string) {
    counter += 1;
    const email = `wish-mail-${name}-${counter}@test.kitcollective`;
    return { ...(await registerSession(app, email)), email };
  }

  async function wisher(name: string) {
    const session = await collector(name);
    await startTrial(app, session.accessToken);
    await createWish(app, session.accessToken, {
      clubId: fixture.clubId,
      seasonId: fixture.seasonId,
      type: "home",
    });
    return session;
  }

  const wishMails = (email: string) =>
    recordedMails.filter(
      (mail) => mail.to === email && mail.subject === "Din ønskede trøje er dukket op",
    );

  it("mails the owner of a wish once, however many wishes the jersey answers", async () => {
    const wanting = await wisher("once");
    await createWish(app, wanting.accessToken, { clubId: fixture.clubId });
    const owner = await collector("owner");
    const jersey = await saveJersey(app, owner.accessToken, fixture);

    await setBidding(app, owner.accessToken, jersey.id, true);
    await settle();

    const [mail, ...rest] = wishMails(wanting.email);
    expect(rest).toHaveLength(0);
    expect(mail?.text).toContain("F.C. København");
    expect(mail?.text).toContain(`Ejer: ${owner.user.handle}`);
    expect(mail?.text).toContain("Status: Åben for bud");
    expect(mail?.text).toContain(`Se trøjen: https://app.test/j/${jersey.id}`);
    expect(mail?.preheader).toBe("En trøje fra din ønskeliste.");
    expect(mail?.text).toContain("fordi du har et ønske på F.C. København");
    expect(mail?.html).toContain("https://api.test/v1/collection/showcase/photos/");
    expect(wishMails(owner.email)).toHaveLength(0);

    await setBidding(app, owner.accessToken, jersey.id, false);
    await settle();
    await setBidding(app, owner.accessToken, jersey.id, true);
    await settle();
    expect(wishMails(wanting.email)).toHaveLength(1);
  });

  it("shows the owner's city only when they share it", async () => {
    const wanting = await wisher("city");
    const owner = await collector("city-owner");
    const { db, pool } = createDb(DATABASE_URL);
    await db.update(user).set({ city: "Aarhus", showCity: true }).where(eq(user.id, owner.user.id));
    await pool.end();
    const jersey = await saveJersey(app, owner.accessToken, fixture);

    await setBidding(app, owner.accessToken, jersey.id, true);
    await settle();

    expect(wishMails(wanting.email)[0]?.text).toContain(`${owner.user.handle} · Aarhus`);
  });

  it("sends nothing with the wish switch off, and follows no other switch", async () => {
    const off = await wisher("off");
    const others = await wisher("others");
    for (const [session, email] of [
      [off, { wishMatches: false }],
      [others, { bids: false, messages: false }],
    ] as const) {
      const response = await app.inject({
        method: "PATCH",
        url: "/v1/identity/notification-prefs",
        headers: auth(session.accessToken),
        payload: { email },
      });
      expect(response.statusCode).toBe(200);
    }
    const owner = await collector("switch-owner");
    const jersey = await saveJersey(app, owner.accessToken, fixture);

    await setBidding(app, owner.accessToken, jersey.id, true);
    await settle();

    expect(wishMails(off.email)).toHaveLength(0);
    expect(wishMails(others.email)).toHaveLength(1);
  });
});

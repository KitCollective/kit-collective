import "reflect-metadata";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import type { SendEmailCommand } from "@aws-sdk/client-ses";
import { createDb, resetDatabase } from "@kit/db";
import { CONSENT_TEXT_VERSIONS } from "@kit/domain";
import { Logger, type LoggerService } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { createMailerAdapter } from "../dist/notify/create-mailer.adapter.js";
import type { OutboundMail } from "../dist/notify/mailer.adapter.js";
import {
  RecordingMailerAdapter,
  recordedMails,
  recordingMailer,
  resetRecordedMails,
} from "../dist/notify/recording-mailer.adapter.js";
import { SesMailerAdapter } from "../dist/notify/ses-mailer.adapter.js";
import { ConfirmationMailService } from "../dist/waitlist/confirmation-mail.service.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const SITE = "https://site.test";
const ASSETS = "https://assets.test/email";
const LEGAL = "Eksempel ApS · CVR 00000000 · Eksempelvej 1";
const CONSENT_TEXT = CONSENT_TEXT_VERSIONS["newsletter-da-1"].consentText;
const LINK = /https:\/\/site\.test\/nyhedsbrev\/bekraeft#([A-Za-z0-9_-]+)/;

const ENV: Record<string, string> = {
  CONSENT_MAIL_ENABLED: "true",
  WEB_BASE_URL: SITE,
  EMAIL_ASSET_BASE_URL: ASSETS,
  EMAIL_LEGAL_LINE: LEGAL,
};
const savedEnv = new Map(Object.keys(ENV).map((key) => [key, process.env[key]]));

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const logged: string[] = [];
const capture = (...args: unknown[]) => {
  logged.push(args.map((arg) => inspect(arg, { depth: 5 })).join(" "));
};
const captureLogger: LoggerService = { log: capture, warn: capture, error: capture };

let app: NestFastifyApplication;
let handle: ReturnType<typeof createDb>;
let nextIp = 0;

// Each request comes from its own address, so a per-IP cap only bites where it is tested.
const freshIp = () => {
  nextIp += 1;
  return `10.${Math.floor(nextIp / 250)}.7.${(nextIp % 250) + 1}`;
};

const post = (url: string, payload: unknown, ip = freshIp()) =>
  app.inject({
    method: "POST",
    url,
    payload: JSON.stringify(payload),
    headers: { "content-type": "application/json" },
    remoteAddress: ip,
  });

const signUp = (email: string, source = "hero") =>
  post("/v1/waitlist", { email, source, textVersion: "newsletter-da-1" });

/** The mail is sent after the signup is answered; this waits until that work is over. */
const settled = () => app.get(ConfirmationMailService).settled();

const signUpAndSettle = async (email: string, source = "hero") => {
  const response = await signUp(email, source);
  await settled();
  return response;
};

const confirm = (token: string, ip?: string) => post("/v1/newsletter/confirm", { token }, ip);

const mailsTo = (email: string) => recordedMails.filter((mail) => mail.to === email);

function tokenIn(mail: OutboundMail | undefined): string {
  const token = mail?.text.match(LINK)?.[1];
  if (!token) {
    throw new Error("The mail carries no confirmation link");
  }
  return token;
}

const tokenFor = async (email: string) => {
  await signUpAndSettle(email);
  return tokenIn(mailsTo(email).at(-1));
};

// The ledger cannot be emptied between tests, so each test uses its own address.
const eventsFor = async (email: string) =>
  (
    await handle.pool.query(
      "SELECT * FROM marketing_consent_event WHERE email = $1 ORDER BY occurred_at",
      [email],
    )
  ).rows;

const eventNames = async (email: string) => (await eventsFor(email)).map((row) => row.event);

const countOf = async (email: string, event: string) =>
  (await eventNames(email)).filter((name) => name === event).length;

const tokenRowsFor = async (email: string) =>
  (
    await handle.pool.query(
      `SELECT t.*, extract(epoch FROM t.expires_at - e.occurred_at) AS lifetime
       FROM marketing_consent_token t
       JOIN marketing_consent_event e ON e.request_id = t.request_id AND e.event = 'requested'
       WHERE e.email = $1`,
      [email],
    )
  ).rows;

/** Writes a ledger event in the past, which an insert-only ledger allows. */
const seedEvent = (email: string, event: string, ago: string, requestId: string = randomUUID()) =>
  handle.pool.query(
    `INSERT INTO marketing_consent_event
       (occurred_at, email, purpose, channel, event, request_id, surface, text_version)
     VALUES (clock_timestamp() - $4::interval, $1, 'newsletter', 'email', $2, $3, 'web:hero', 'newsletter-da-1')`,
    [email, event, requestId, ago],
  );

/** An earlier request with its own live link, for the cases the hourly mail limit would block. */
const seedRequest = async (email: string, ago: string) => {
  const requestId = randomUUID();
  const token = randomBytes(32).toString("base64url");
  await seedEvent(email, "requested", ago, requestId);
  await handle.pool.query(
    `INSERT INTO marketing_consent_token (request_id, token_hash, expires_at)
     VALUES ($1, $2, clock_timestamp() + interval '6 days')`,
    [requestId, sha256(token)],
  );
  return { requestId, token };
};

beforeAll(async () => {
  Object.assign(process.env, ENV);
  process.env.DATABASE_URL = DATABASE_URL;
  await resetDatabase(DATABASE_URL, migrationsFolder);
  handle = createDb(DATABASE_URL);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix("v1");
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});

beforeEach(() => {
  Object.assign(process.env, ENV);
  // The recorder stands in for SES here; the not-sent test turns this back on.
  recordingMailer.recordsOnly = false;
  resetRecordedMails();
  logged.length = 0;
  Logger.overrideLogger(captureLogger);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  recordingMailer.recordsOnly = true;
  await app.close();
  await handle.pool.end();
  for (const [key, value] of savedEnv) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("the confirmation mail", () => {
  it("sends one mail for one request and appends confirmation_sent", async () => {
    const response = await signUpAndSettle("one@example.com", "closing");

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(mailsTo("one@example.com")).toHaveLength(1);
    const events = await eventsFor("one@example.com");
    expect(events).toMatchObject([
      { event: "requested", surface: "web:closing" },
      {
        event: "confirmation_sent",
        purpose: "newsletter",
        channel: "email",
        surface: "web:closing",
        text_version: "newsletter-da-1",
        request_id: events[0].request_id,
      },
    ]);
  });

  it("holds the approved copy, the exact consent text and nothing else", async () => {
    await signUpAndSettle("copy@example.com");

    const [mail] = mailsTo("copy@example.com");
    const token = tokenIn(mail);
    expect(mail?.subject).toBe("Bekræft din tilmelding til KitCollective");
    expect(mail?.preheader).toBe("Ét tryk, så er du tilmeldt.");
    expect(mail?.text).toBe(
      [
        "Nogen har skrevet denne e-mailadresse op til KitCollective.",
        `Du siger ja til: "${CONSENT_TEXT}"`,
        `Bekræft tilmelding: ${SITE}/nyhedsbrev/bekraeft#${token}`,
        "Linket virker i 7 dage. Var det ikke dig, så gør ingenting. Så får du ingen mails fra os.",
        `${LEGAL} · Privatliv: ${SITE}/privatliv`,
      ].join("\n\n"),
    );
    expect(mail?.html).toContain(CONSENT_TEXT);
    expect(mail?.html).toContain(`href="${SITE}/nyhedsbrev/bekraeft#${token}"`);
    expect(mail?.html).toContain(`href="${SITE}/privatliv"`);
    expect(mail?.html).toContain(LEGAL);
  });

  it("stores only the hash of a 32 byte token, valid for 7 days", async () => {
    const token = await tokenFor("hash@example.com");

    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    const rows = await tokenRowsFor("hash@example.com");
    expect(rows).toMatchObject([{ token_hash: sha256(token), used_at: null }]);
    expect(Number(rows[0].lifetime)).toBeGreaterThan(7 * 86_400 - 60);
    expect(Number(rows[0].lifetime)).toBeLessThan(7 * 86_400 + 60);
    expect(JSON.stringify([rows, await eventsFor("hash@example.com")])).not.toContain(token);
  });

  it("carries nothing that could track an opening or a click", async () => {
    await signUpAndSettle("track-a@example.com");
    await signUpAndSettle("track-b@example.com");
    const [first] = mailsTo("track-a@example.com");
    const [second] = mailsTo("track-b@example.com");
    if (!first) {
      throw new Error("No mail was recorded");
    }

    // Apart from the token, two recipients get the same bytes: no per-person image or link.
    expect(first.html.replaceAll(tokenIn(first), "TOKEN")).toBe(
      second?.html.replaceAll(tokenIn(second), "TOKEN"),
    );
    const images = [...(first.html.matchAll(/<img[^>]*\ssrc="([^"]*)"/g) ?? [])].map((m) => m[1]);
    expect(images.every((src) => src?.startsWith(`${ASSETS}/lockup-`))).toBe(true);
    const anchors = first.html.match(/<a\s[^>]*>/g) ?? [];
    expect(anchors).toHaveLength(2);
    expect(anchors.every((anchor) => anchor.includes(" ses:no-track "))).toBe(true);

    // What the SES adapter hands to SES: no configuration set, which is what turns tracking on.
    const sent: SendEmailCommand["input"][] = [];
    vi.stubEnv("SES_FROM", "hello@example.test");
    vi.stubEnv("AWS_REGION", "eu-west-1");
    await new SesMailerAdapter({
      async send(command: SendEmailCommand) {
        sent.push(command.input);
        return {};
      },
    }).send(first);
    expect(Object.keys(sent[0] ?? {}).sort()).toEqual(["Destination", "Message", "Source"]);
    expect(sent[0]?.Message?.Body?.Html?.Data).toBe(first.html);
  });

  it("sends nothing for a signup without a text version", async () => {
    await post("/v1/waitlist", { email: "launch@example.com", source: "hero" });
    await settled();

    expect(recordedMails).toEqual([]);
    expect(await eventNames("launch@example.com")).toEqual([]);
  });

  it("answers the signup without waiting for the mailer", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(recordingMailer, "send").mockImplementation(() => held);

    const response = await signUp("slow@example.com");

    expect(response.statusCode).toBe(204);
    expect(await countOf("slow@example.com", "confirmation_sent")).toBe(0);
    release();
    await settled();
    expect(await countOf("slow@example.com", "confirmation_sent")).toBe(1);
  });

  it("keeps the signup when the mailer refuses, and records no sent mail", async () => {
    vi.spyOn(recordingMailer, "send").mockRejectedValueOnce(
      new Error("rejected refused@example.com"),
    );

    const response = await signUpAndSettle("refused@example.com");

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(await eventNames("refused@example.com")).toEqual(["requested"]);
    expect(await tokenRowsFor("refused@example.com")).toEqual([]);
    expect(logged.join("\n")).toContain("newsletter-confirm");
    expect(logged.join("\n")).not.toContain("refused@example.com");

    // A mail the mailer never accepted does not use up the limit.
    await signUpAndSettle("refused@example.com");
    expect(mailsTo("refused@example.com")).toHaveLength(1);
  });

  it("sends nothing without WEB_BASE_URL and names the key once", async () => {
    delete process.env.WEB_BASE_URL;

    const first = await signUpAndSettle("nobase@example.com");
    const second = await signUpAndSettle("nobase@example.com");

    expect([first.statusCode, second.statusCode]).toEqual([204, 204]);
    expect(recordedMails).toEqual([]);
    expect(await eventNames("nobase@example.com")).toEqual(["requested", "requested"]);
    expect(await tokenRowsFor("nobase@example.com")).toEqual([]);
    expect(logged.filter((line) => line.includes("WEB_BASE_URL"))).toHaveLength(1);
    expect(logged.join("\n")).not.toContain("nobase@example.com");
  });

  it.each([
    ["unset", undefined],
    ["blank", "   "],
    ["placeholder", "[MANGLER: juridisk afsenderlinje]"],
  ])("sends nothing while EMAIL_LEGAL_LINE is %s", async (label, value) => {
    const email = `nolegal-${label}@example.com`;
    if (value === undefined) {
      delete process.env.EMAIL_LEGAL_LINE;
    } else {
      process.env.EMAIL_LEGAL_LINE = value;
    }

    const response = await signUpAndSettle(email);

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(recordedMails).toEqual([]);
    expect(await eventNames(email)).toEqual(["requested"]);
    expect(await tokenRowsFor(email)).toEqual([]);
    expect(logged.join("\n")).toContain("newsletter-confirm NOT SENT: EMAIL_LEGAL_LINE");
    expect(logged.join("\n")).not.toContain(email);

    // The mail that never left does not use up the limit.
    process.env.EMAIL_LEGAL_LINE = LEGAL;
    await signUpAndSettle(email);
    expect(mailsTo(email)).toHaveLength(1);
  });

  it.each([
    ["unset", undefined],
    ["blank", ""],
    ["false", "false"],
    ["uppercase", "TRUE"],
    ["padded", " true "],
  ])("sends nothing while CONSENT_MAIL_ENABLED is %s", async (label, value) => {
    const email = `flag-${label}@example.com`;
    if (value === undefined) {
      delete process.env.CONSENT_MAIL_ENABLED;
    } else {
      process.env.CONSENT_MAIL_ENABLED = value;
    }

    const response = await signUpAndSettle(email);

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(recordedMails).toEqual([]);
    expect(await eventNames(email)).toEqual(["requested"]);
    expect(await tokenRowsFor(email)).toEqual([]);
    expect(logged.join("\n")).toContain("newsletter-confirm NOT SENT: CONSENT_MAIL_ENABLED");
    expect(logged.join("\n")).not.toContain(email);

    // Only the exact value sends, and the mail that never left used up no limit.
    process.env.CONSENT_MAIL_ENABLED = "true";
    await signUpAndSettle(email);
    expect(mailsTo(email)).toHaveLength(1);
    expect(await countOf(email, "confirmation_sent")).toBe(1);
  });

  it("names CONSENT_MAIL_ENABLED also when the lane has no WEB_BASE_URL", async () => {
    delete process.env.CONSENT_MAIL_ENABLED;
    delete process.env.WEB_BASE_URL;

    await signUpAndSettle("flag-first@example.com");

    expect(logged.join("\n")).toContain("newsletter-confirm NOT SENT: CONSENT_MAIL_ENABLED");
  });

  it("records no sent mail without MAILER_ADAPTER=ses and says it was not sent", async () => {
    vi.stubEnv("MAILER_ADAPTER", "");
    // Without ses the API gets the recorder, and a recorder as built delivers to nobody.
    expect(createMailerAdapter()).toBe(recordingMailer);
    expect(new RecordingMailerAdapter().recordsOnly).toBe(true);
    recordingMailer.recordsOnly = true;

    const response = await signUpAndSettle("noses@example.com");

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(recordedMails).toEqual([]);
    expect(await eventNames("noses@example.com")).toEqual(["requested"]);
    expect(await tokenRowsFor("noses@example.com")).toEqual([]);
    expect(logged.join("\n")).toContain("newsletter-confirm NOT SENT: MAILER_ADAPTER");
    expect(logged.join("\n")).not.toContain("noses@example.com");

    // The mail that never left does not use up the limit.
    recordingMailer.recordsOnly = false;
    await signUpAndSettle("noses@example.com");
    expect(mailsTo("noses@example.com")).toHaveLength(1);
    expect(await countOf("noses@example.com", "confirmation_sent")).toBe(1);
  });

  it("sends nothing to a Suspended User", async () => {
    await handle.pool.query(
      `INSERT INTO "user" (email, password_hash, handle, suspended_at, suspended_by, suspended_reason)
       VALUES ('suspended@example.com', 'x', 'suspended', now(), gen_random_uuid(), 'test')`,
    );

    const response = await signUpAndSettle("suspended@example.com");

    expect(response.statusCode).toBe(204);
    expect(recordedMails).toEqual([]);
    expect(await eventNames("suspended@example.com")).toEqual(["requested"]);
  });
});

describe("the confirmation mail limits per address", () => {
  it("sends at most one mail an hour, with the same answer to the signup", async () => {
    const first = await signUpAndSettle("hourly@example.com");
    const second = await signUpAndSettle("hourly@example.com");

    expect([second.statusCode, second.body]).toEqual([first.statusCode, first.body]);
    expect(mailsTo("hourly@example.com")).toHaveLength(1);
    expect(await countOf("hourly@example.com", "requested")).toBe(2);
    expect(await countOf("hourly@example.com", "confirmation_sent")).toBe(1);
  });

  it("sends again once the hour has passed", async () => {
    await seedEvent("later@example.com", "confirmation_sent", "61 minutes");

    await signUpAndSettle("later@example.com");

    expect(mailsTo("later@example.com")).toHaveLength(1);
  });

  it("sends at most three mails in 30 days", async () => {
    for (const ago of ["2 hours", "3 days", "29 days"]) {
      await seedEvent("three@example.com", "confirmation_sent", ago);
    }
    for (const ago of ["2 hours", "3 days", "31 days"]) {
      await seedEvent("two@example.com", "confirmation_sent", ago);
    }

    await signUpAndSettle("three@example.com");
    await signUpAndSettle("two@example.com");

    expect(mailsTo("three@example.com")).toHaveLength(0);
    expect(mailsTo("two@example.com")).toHaveLength(1);
  });

  it("holds the limit when signups arrive at the same time", async () => {
    const send = recordingMailer.send.bind(recordingMailer);
    vi.spyOn(recordingMailer, "send").mockImplementation(async (mail) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      await send(mail);
    });

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => signUp("burst@example.com")),
    );
    await settled();

    expect(responses.map((response) => response.statusCode)).toEqual(Array(8).fill(204));
    expect(mailsTo("burst@example.com")).toHaveLength(1);
    expect(await countOf("burst@example.com", "confirmation_sent")).toBe(1);
    expect(await tokenRowsFor("burst@example.com")).toHaveLength(1);
  });

  it.each(["confirmed", "suppressed"])("sends nothing to a %s address", async (state) => {
    const email = `quiet-${state}@example.com`;
    await seedEvent(email, state, "2 days");

    const response = await signUpAndSettle(email);

    expect([response.statusCode, response.body]).toEqual([204, ""]);
    expect(mailsTo(email)).toHaveLength(0);
    expect(await eventNames(email)).toEqual([state, "requested"]);
  });

  it("asks a withdrawn address again, which stays withdrawn until it confirms", async () => {
    await seedEvent("back@example.com", "confirmed", "20 days");
    await seedEvent("back@example.com", "withdrawn", "10 days");

    const token = await tokenFor("back@example.com");

    expect(await eventNames("back@example.com")).toEqual([
      "confirmed",
      "withdrawn",
      "requested",
      "confirmation_sent",
    ]);
    expect((await confirm(token)).json()).toEqual({ status: "confirmed" });
    expect((await eventNames("back@example.com")).at(-1)).toBe("confirmed");
  });
});

describe("POST /v1/newsletter/confirm", () => {
  it("confirms on the first press and appends one confirmed event", async () => {
    const token = await tokenFor("press@example.com");
    expect(await countOf("press@example.com", "confirmed")).toBe(0);

    const response = await confirm(token);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "confirmed" });
    const events = await eventsFor("press@example.com");
    expect(events.at(-1)).toMatchObject({
      event: "confirmed",
      purpose: "newsletter",
      channel: "email",
      surface: "web:confirm-page",
      text_version: "newsletter-da-1",
      request_id: events[0].request_id,
    });
    expect((await tokenRowsFor("press@example.com"))[0].used_at).toBeInstanceOf(Date);
  });

  it("shows confirmed on a second press without a second event", async () => {
    const token = await tokenFor("again@example.com");
    await confirm(token);

    const response = await confirm(token);

    expect([response.statusCode, response.json()]).toEqual([200, { status: "confirmed" }]);
    expect(await countOf("again@example.com", "confirmed")).toBe(1);
  });

  it("appends one confirmed event when the button is pressed twice at once", async () => {
    const token = await tokenFor("double@example.com");

    const responses = await Promise.all(Array.from({ length: 5 }, () => confirm(token)));

    expect(responses.map((response) => response.json().status)).toEqual(Array(5).fill("confirmed"));
    expect(await countOf("double@example.com", "confirmed")).toBe(1);
  });

  it("appends one confirmed event across two links of one address", async () => {
    const older = await seedRequest("links@example.com", "2 days");
    const newer = await tokenFor("links@example.com");

    expect((await confirm(newer)).json()).toEqual({ status: "confirmed" });
    expect((await confirm(older.token)).json()).toEqual({ status: "confirmed" });

    expect(await countOf("links@example.com", "confirmed")).toBe(1);
  });

  it("answers expired for an unknown token and changes nothing", async () => {
    const before = (await handle.pool.query("SELECT count(*) FROM marketing_consent_event")).rows;

    const response = await confirm(randomBytes(32).toString("base64url"));

    expect([response.statusCode, response.json()]).toEqual([200, { status: "expired" }]);
    expect((await handle.pool.query("SELECT count(*) FROM marketing_consent_event")).rows).toEqual(
      before,
    );
  });

  it.each([
    ["an unused", false],
    ["a used", true],
  ])("answers expired for %s link older than 7 days", async (_label, pressFirst) => {
    const email = `old-${pressFirst}@example.com`;
    const token = await tokenFor(email);
    if (pressFirst) {
      await confirm(token);
    }
    await handle.pool.query(
      "UPDATE marketing_consent_token SET expires_at = clock_timestamp() - interval '1 second' WHERE token_hash = $1",
      [sha256(token)],
    );
    const before = await eventNames(email);

    const response = await confirm(token);

    expect([response.statusCode, response.json()]).toEqual([200, { status: "expired" }]);
    expect(await eventNames(email)).toEqual(before);
  });

  it.each(["withdrawn", "suppressed"])(
    "never confirms a %s address again from a used link",
    async (state) => {
      const email = `used-${state}@example.com`;
      const token = await tokenFor(email);
      await confirm(token);
      await seedEvent(email, state, "0 seconds");

      const response = await confirm(token);

      expect([response.statusCode, response.json()]).toEqual([200, { status: "expired" }]);
      expect((await eventNames(email)).at(-1)).toBe(state);
      expect(await countOf(email, "confirmed")).toBe(1);
    },
  );

  it.each(["withdrawn", "suppressed"])(
    "never confirms from an unused link asked for before the address was %s",
    async (state) => {
      const email = `unused-${state}@example.com`;
      const token = await tokenFor(email);
      await seedEvent(email, state, "0 seconds");

      const response = await confirm(token);

      expect([response.statusCode, response.json()]).toEqual([200, { status: "expired" }]);
      expect(await countOf(email, "confirmed")).toBe(0);
    },
  );

  it("changes nothing when the link is only opened", async () => {
    const token = await tokenFor("opened@example.com");

    const response = await app.inject({
      method: "GET",
      url: `/v1/newsletter/confirm?token=${token}`,
      remoteAddress: freshIp(),
    });

    expect(response.statusCode).toBe(404);
    expect(await countOf("opened@example.com", "confirmed")).toBe(0);
    expect((await tokenRowsFor("opened@example.com"))[0].used_at).toBeNull();
  });

  it.each([
    ["no token", {}],
    ["an empty token", { token: "" }],
    ["a token that is not text", { token: 7 }],
    ["an oversized token", { token: "a".repeat(257) }],
    ["an unknown field", { token: "abc", email: "x@example.com" }],
  ])("answers 400 for %s", async (_label, body) => {
    const response = await post("/v1/newsletter/confirm", body);

    expect(response.statusCode).toBe(400);
  });

  it("stops one IP address after the cap", async () => {
    const ip = "198.51.100.9";
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      statuses.push((await confirm("nope", ip)).statusCode);
    }

    expect(statuses).toEqual([...Array(20).fill(200), 429]);
    expect((await confirm("nope")).statusCode).toBe(200);
  });
});

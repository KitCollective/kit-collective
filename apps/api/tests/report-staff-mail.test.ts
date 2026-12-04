import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectionReportConversationResponseSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import { conversation, createDb, resetDatabase, user } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import type { MailerAdapter, OutboundMail } from "../dist/notify/mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const ADMIN_BASE = "https://admin.example.test";

type Account = { id: string; email: string; token: string };

/** Records what was sent, and can be told to fail. */
class TestMailer implements MailerAdapter {
  sent: OutboundMail[] = [];
  failing = false;
  async send(mail: OutboundMail): Promise<void> {
    if (this.failing) {
      throw new Error("mailer down");
    }
    this.sent.push(mail);
  }
}

describe("Staff is mailed when a Collector files a report", () => {
  const mailer = new TestMailer();
  let app: NestFastifyApplication;
  let db: ReturnType<typeof createDb>["db"];
  let pool: ReturnType<typeof createDb>["pool"];
  let staff: Account;
  let otherStaff: Account;
  let reporter: Account;
  let reported: Account;
  let bystander: Account;

  async function register(email: string): Promise<Account> {
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    const session = identitySessionSchema.parse(JSON.parse(response.body));
    return { id: session.user.id, email, token: session.accessToken };
  }

  async function reportPeer(from: Account, about: Account, reason?: string) {
    const response = await app.inject({
      method: "POST",
      url: `/v1/moderation/peers/${about.id}/report`,
      headers: { authorization: `Bearer ${from.token}` },
      payload: reason === undefined ? {} : { reason },
    });
    expect(response.statusCode, response.body).toBe(201);
    return collectionReportConversationResponseSchema.parse(JSON.parse(response.body)).reportId;
  }

  const sentTo = () => mailer.sent.map((mail) => mail.to).sort();

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.ADMIN_BASE_URL = ADMIN_BASE;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    ({ db, pool } = createDb(DATABASE_URL));

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    staff = await register("mail-staff@example.com");
    otherStaff = await register("mail-staff-two@example.com");
    reporter = await register("mail-reporter@example.com");
    reported = await register("mail-reported@example.com");
    bystander = await register("mail-bystander@example.com");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, staff.id));
    await db.update(user).set({ role: "admin" }).where(eq(user.id, otherStaff.id));
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM moderation_report");
    await pool.query("DELETE FROM conversation");
    mailer.sent = [];
    mailer.failing = false;
  });

  afterAll(async () => {
    delete process.env.ADMIN_BASE_URL;
    await app.close();
    await pool.end();
  });

  it("mails each Staff account once, and no Collector", async () => {
    await reportPeer(reporter, reported, "Selling fakes");

    expect(sentTo()).toEqual([staff.email, otherStaff.email].sort());
  });

  it("says the reason and when, and links to the report in Admin", async () => {
    const id = await reportPeer(reporter, reported, "Selling <b>fakes</b>");

    const [mail] = mailer.sent;
    expect(mail?.subject).toBe("New report in KitCollective");
    expect(mail?.text).toContain("Selling <b>fakes</b>");
    expect(mail?.text).toContain(`${ADMIN_BASE}/collectors/reports/${id}`);
    expect(mail?.html).toContain(`href="${ADMIN_BASE}/collectors/reports/${id}"`);
    expect(mail?.html).toContain("Selling &lt;b&gt;fakes&lt;/b&gt;");
    expect(mail?.text).toMatch(/Filed \d{1,2} \w{3} \d{4}, \d{2}:\d{2} UTC/);
  });

  it("links on the Admin verify mails' origin when ADMIN_BASE_URL is not set", async () => {
    const authUrl = process.env.BETTER_AUTH_URL;
    delete process.env.ADMIN_BASE_URL;
    process.env.BETTER_AUTH_URL = "https://auth-origin.example.test/";
    try {
      const id = await reportPeer(reporter, reported, "Rude");
      expect(mailer.sent[0]?.text).toContain(
        `https://auth-origin.example.test/collectors/reports/${id}`,
      );
    } finally {
      process.env.ADMIN_BASE_URL = ADMIN_BASE;
      if (authUrl === undefined) {
        delete process.env.BETTER_AUTH_URL;
      } else {
        process.env.BETTER_AUTH_URL = authUrl;
      }
    }
  });

  it("says when no reason was given", async () => {
    await reportPeer(reporter, reported);

    expect(mailer.sent[0]?.text).toContain("No reason given.");
  });

  it("names no e-mail address or handle of either Collector", async () => {
    await reportPeer(reporter, reported, "Rude");
    const [handles] = await db
      .select({ reporter: user.handle })
      .from(user)
      .where(eq(user.id, reporter.id));
    const [reportedRow] = await db
      .select({ handle: user.handle })
      .from(user)
      .where(eq(user.id, reported.id));

    const [mail] = mailer.sent;
    for (const leak of [reporter.email, reported.email, handles?.reporter, reportedRow?.handle]) {
      expect(leak).toBeTruthy();
      expect(`${mail?.subject} ${mail?.text} ${mail?.html}`).not.toContain(leak);
    }
  });

  it("mails for a report filed from a Conversation too", async () => {
    const [lower, upper] =
      reporter.id < reported.id ? [reporter.id, reported.id] : [reported.id, reporter.id];
    const [row] = await db
      .insert(conversation)
      .values({ lowerCollectorId: lower, upperCollectorId: upper })
      .returning({ id: conversation.id });
    const response = await app.inject({
      method: "POST",
      url: `/v1/moderation/conversations/${row?.id}/report`,
      headers: { authorization: `Bearer ${reporter.token}` },
      payload: { reason: "Threats" },
    });
    expect(response.statusCode).toBe(201);

    expect(sentTo()).toEqual([staff.email, otherStaff.email].sort());
  });

  it("files the report and answers as usual when the mailer fails", async () => {
    mailer.failing = true;

    const id = await reportPeer(reporter, reported, "Rude");

    const { rows } = await pool.query("SELECT id FROM moderation_report WHERE id = $1", [id]);
    expect(rows).toHaveLength(1);
    expect(mailer.sent).toEqual([]);
  });

  it("mails once when the same Collector reports the same Collector twice in a minute", async () => {
    await reportPeer(reporter, reported, "Rude");
    await reportPeer(reporter, reported, "Rude again");

    expect(sentTo()).toEqual([staff.email, otherStaff.email].sort());
  });

  it("mails again for another reporter, or about another Collector", async () => {
    await reportPeer(reporter, reported, "Rude");
    await reportPeer(bystander, reported, "Also rude");
    await reportPeer(reporter, bystander, "Spam");

    expect(mailer.sent).toHaveLength(6);
  });

  it("mails again when the earlier report from the same Collector is over a minute old", async () => {
    await reportPeer(reporter, reported, "Rude");
    await pool.query("UPDATE moderation_report SET created_at = now() - interval '61 seconds'");
    mailer.sent = [];

    await reportPeer(reporter, reported, "Rude again");

    expect(mailer.sent).toHaveLength(2);
  });
});

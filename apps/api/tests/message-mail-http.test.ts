import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type collectionSendMessageResponseSchema, identitySessionSchema } from "@kit/api-contract";
import { createDb, messageMail, resetDatabase } from "@kit/db";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { composeMail } from "../dist/notify/kinds/registry.js";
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

/** The unread wait of this suite, in place of the locked 15 minutes. */
const DELAY_MS = 300;
/** Long enough for the wait and a sweep to have happened if a mail was going to go. */
const SETTLE_MS = DELAY_MS * 4;

type Session = ReturnType<typeof identitySessionSchema.parse>;
type Sent = ReturnType<typeof collectionSendMessageResponseSchema.parse>;

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const mailer = {
  async send(mail: OutboundMail) {
    recordedMails.push(mail);
  },
};

describe("The message mail (08) waits for a message to stay unread /v1", () => {
  let app: NestFastifyApplication;
  let helperDb: ReturnType<typeof createDb>;
  let counter = 0;
  const env = { ...process.env };

  const register = async (name: string): Promise<Session & { email: string }> => {
    counter += 1;
    const email = `${name}-${counter}@example.com`;
    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/register",
      payload: { email, password: "password123" },
    });
    return { ...identitySessionSchema.parse(response.json()), email };
  };

  const auth = (session: Session) => ({ authorization: `Bearer ${session.accessToken}` });

  const write = async (from: Session, to: Session, text: string): Promise<Sent> => {
    const response = await app.inject({
      method: "POST",
      url: `/v1/collection/peers/${to.user.id}/messages`,
      headers: auth(from),
      payload: { text },
    });
    expect(response.statusCode).toBe(201);
    return response.json();
  };

  const open = async (reader: Session, { conversationId }: Sent) => {
    const response = await app.inject({
      method: "GET",
      url: `/v1/collection/conversations/${conversationId}`,
      headers: auth(reader),
    });
    expect(response.statusCode).toBe(200);
  };

  const pair = async (name: string) => ({
    sender: await register(`from-${name}`),
    recipient: await register(`to-${name}`),
  });

  /** Registering mails too; only the message mail is this suite's. */
  const mailsTo = (email: string) =>
    recordedMails.filter((mail) => mail.to === email && mail.subject.startsWith("Ny besked"));

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.JWT_SECRET = "test-jwt-secret";
    process.env.APP_LINK_BASE_URL = "https://app.test";
    process.env.MESSAGE_MAIL_DELAY_MS = String(DELAY_MS);
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);
    helperDb = createDb(DATABASE_URL);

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
    await helperDb.pool.end();
  });

  beforeEach(async () => {
    resetRecordedMails();
    await clearAuthThrottleHits();
  });

  it("mails an unread message once, with its text and a link to the Conversation", async () => {
    const { sender, recipient } = await pair("unread");
    const sent = await write(sender, recipient, "Har du den stadig?");
    expect(mailsTo(recipient.email)).toHaveLength(0);

    await settle();

    const [mail, ...rest] = mailsTo(recipient.email);
    expect(rest).toHaveLength(0);
    expect(mail?.subject).toBe(`Ny besked fra ${sender.user.handle}`);
    expect(mail?.preheader).toBe(`Fra ${sender.user.handle}.`);
    expect(mail?.text).toContain(
      "Du får denne mail, fordi mail om beskeder er slået til. Slå fra under Notifikationer.",
    );
    expect(mail?.text).toContain("Har du den stadig?");
    expect(mail?.text).toContain(`Svar: https://app.test/c/${sent.conversationId}`);
    expect(mailsTo(sender.email)).toHaveLength(0);
  });

  it.each([
    ["image", "frederik_kits har sendt et billede."],
    ["jersey", "frederik_kits har sendt en trøje."],
  ] as const)("says what was sent when a message of kind %s has no words", (content, line) => {
    const mail = composeMail({
      kind: "message-new",
      to: "reader@example.com",
      data: { senderHandle: "frederik_kits", conversationId: "c1", content },
    });

    expect(mail.text).toContain(line);
  });

  it("sends nothing when the message is opened in time", async () => {
    const { sender, recipient } = await pair("opened");
    const sent = await write(sender, recipient, "Hej");
    await open(recipient, sent);

    await settle();

    expect(mailsTo(recipient.email)).toHaveLength(0);
  });

  it("mails a Conversation once until it is opened, and again after that", async () => {
    const { sender, recipient } = await pair("again");
    const sent = await write(sender, recipient, "Første");
    await write(sender, recipient, "Anden");
    await settle();
    await write(sender, recipient, "Tredje");
    await settle();
    expect(mailsTo(recipient.email).map((mail) => mail.text.includes("Første"))).toEqual([true]);

    await open(recipient, sent);
    resetRecordedMails();
    await write(sender, recipient, "Fjerde");
    await settle();

    expect(mailsTo(recipient.email)).toHaveLength(1);
    expect(mailsTo(recipient.email)[0]?.text).toContain("Fjerde");
  });

  it("follows the message switch, not the bid switch", async () => {
    const { sender, recipient } = await pair("switch");
    const patch = (payload: { email: { bids?: boolean; messages?: boolean } }) =>
      app.inject({
        method: "PATCH",
        url: "/v1/identity/notification-prefs",
        headers: auth(recipient),
        payload,
      });

    expect((await patch({ email: { messages: false } })).statusCode).toBe(200);
    const sent = await write(sender, recipient, "Slået fra");
    await settle();
    expect(mailsTo(recipient.email)).toHaveLength(0);

    expect((await patch({ email: { messages: true, bids: false } })).statusCode).toBe(200);
    await open(recipient, sent);
    await write(sender, recipient, "Slået til");
    await settle();
    expect(mailsTo(recipient.email)).toHaveLength(1);
  });

  it("sends nothing when either Collector has blocked the other in the meantime", async () => {
    const { sender, recipient } = await pair("blocked");
    const sent = await write(sender, recipient, "Hej");
    const block = await app.inject({
      method: "POST",
      url: `/v1/moderation/conversations/${sent.conversationId}/block`,
      headers: auth(recipient),
    });
    expect(block.statusCode).toBeLessThan(300);

    await settle();

    expect(mailsTo(recipient.email)).toHaveLength(0);
  });

  it("keeps what is waiting in the database, so a restart does not lose it", async () => {
    const { sender, recipient } = await pair("stored");
    await write(sender, recipient, "Venter");

    const waiting = await helperDb.db
      .select()
      .from(messageMail)
      .where(eq(messageMail.recipientId, recipient.user.id));

    expect(waiting.map((row) => row.sentAt)).toEqual([null]);
  });
});

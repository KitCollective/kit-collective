import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspect } from "node:util";
import type { SendEmailCommand } from "@aws-sdk/client-ses";
import { resetDatabase } from "@kit/db";
import { Logger, type LoggerService } from "@nestjs/common";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../dist/app.module.js";
import { createMailerAdapter } from "../dist/notify/create-mailer.adapter.js";
import { MAILER } from "../dist/notify/mailer.token.js";
import { recordingMailer } from "../dist/notify/recording-mailer.adapter.js";
import { SesMailerAdapter } from "../dist/notify/ses-mailer.adapter.js";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const SENDER = "hello@kitcollective.app";
const SUPPORT = "support@kitcollective.app";

const MAIL = {
  to: "samler@example.test",
  subject: "123456 er din kode",
  preheader: "Forhåndsvisning",
  html: "<p>123456</p>",
  text: "Din kode er 123456",
};

/** Everything of the mail that must never reach a log line or an error. */
const PRIVATE = [MAIL.to, "123456", MAIL.text, MAIL.html, "secret-access-key"];

const ENV_KEYS = [
  "MAILER_ADAPTER",
  "SES_FROM",
  "AWS_REGION",
  "MAIL_REPLY_TO",
  "AWS_SECRET_ACCESS_KEY",
] as const;
const saved = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));

const logged: string[] = [];
const capture = (...args: unknown[]) => {
  logged.push(args.map((arg) => inspect(arg, { depth: 5 })).join(" "));
};
const captureLogger: LoggerService = { log: capture, warn: capture, error: capture };

beforeEach(() => {
  delete process.env.MAILER_ADAPTER;
  delete process.env.MAIL_REPLY_TO;
  process.env.SES_FROM = SENDER;
  process.env.AWS_REGION = "eu-west-1";
  process.env.AWS_SECRET_ACCESS_KEY = "secret-access-key";
  logged.length = 0;
  Logger.overrideLogger(captureLogger);
});

afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

function acceptingClient() {
  const sent: { input: SendEmailCommand["input"]; signal: AbortSignal }[] = [];
  return {
    sent,
    async send(command: SendEmailCommand, options: { abortSignal: AbortSignal }) {
      sent.push({ input: command.input, signal: options.abortSignal });
      return { MessageId: "message-id" };
    },
  };
}

/** Rejects the way SES does in the sandbox: the message quotes the recipient. */
function rejectingClient() {
  return {
    async send(command: SendEmailCommand): Promise<never> {
      const recipient = command.input.Destination?.ToAddresses?.[0];
      const error = new Error(
        `Email address is not verified: ${recipient} ${command.input.Message?.Body?.Text?.Data}`,
      );
      error.name = "MessageRejected";
      throw Object.assign(error, { $metadata: { httpStatusCode: 400, requestId: "req-1" } });
    },
  };
}

describe("SES mailer send", () => {
  it("sends one SendEmail with the configured sender, recipient and both bodies", async () => {
    const client = acceptingClient();

    await new SesMailerAdapter(client).send(MAIL);

    expect(client.sent.map((call) => call.input)).toEqual([
      {
        Source: SENDER,
        Destination: { ToAddresses: [MAIL.to] },
        Message: {
          Subject: { Data: MAIL.subject, Charset: "UTF-8" },
          Body: {
            Html: { Data: MAIL.html, Charset: "UTF-8" },
            Text: { Data: MAIL.text, Charset: "UTF-8" },
          },
        },
      },
    ]);
    expect(client.sent[0]?.signal.aborted).toBe(false);
  });

  it("adds Reply-To when MAIL_REPLY_TO is set", async () => {
    process.env.MAIL_REPLY_TO = SUPPORT;
    const client = acceptingClient();

    await new SesMailerAdapter(client).send(MAIL);

    expect(client.sent[0]?.input.ReplyToAddresses).toEqual([SUPPORT]);
  });

  it("rejects with the AWS error code, status and request id", async () => {
    await expect(new SesMailerAdapter(rejectingClient()).send(MAIL)).rejects.toMatchObject({
      name: "SesSendError",
      message: "SES did not accept the mail (MessageRejected, HTTP 400, request req-1).",
    });
  });

  it("keeps the address, code, body and credentials out of the error and the log", async () => {
    const failure: unknown = await new SesMailerAdapter(rejectingClient())
      .send(MAIL)
      .catch((error: unknown) => error);

    const everything = [inspect(failure, { depth: 5 }), ...logged].join("\n");
    expect(everything).toContain("MessageRejected");
    for (const secret of PRIVATE) {
      expect(everything).not.toContain(secret);
    }
  });
});

describe("SES mailer startup", () => {
  beforeEach(() => {
    process.env.MAILER_ADAPTER = "ses";
  });

  it("creates the SES mailer when the sender and region are set", () => {
    expect(createMailerAdapter()).toBeInstanceOf(SesMailerAdapter);
  });

  it.each(["SES_FROM", "AWS_REGION"])("refuses to start without %s", (key) => {
    process.env[key] = "  ";
    expect(() => createMailerAdapter()).toThrow(`${key} must be set when MAILER_ADAPTER=ses.`);
  });

  it("names both when both are missing", () => {
    delete process.env.SES_FROM;
    delete process.env.AWS_REGION;
    expect(() => createMailerAdapter()).toThrow(
      "SES_FROM and AWS_REGION must be set when MAILER_ADAPTER=ses.",
    );
  });

  it("needs neither for the recording mailer", () => {
    delete process.env.MAILER_ADAPTER;
    delete process.env.SES_FROM;
    delete process.env.AWS_REGION;
    expect(createMailerAdapter()).toBe(recordingMailer);
  });
});

describe("A sign-in code SES refuses, over HTTP", () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
    process.env.SES_FROM = SENDER;
    process.env.AWS_REGION = "eu-west-1";
    delete process.env.R2_ENDPOINT;
    await resetDatabase(DATABASE_URL, migrationsFolder);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(new SesMailerAdapter(rejectingClient()))
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("fails the request and logs the reason without the address or the mail", async () => {
    const email = "refused@example.com";

    const response = await app.inject({
      method: "POST",
      url: "/v1/identity/code",
      payload: { email },
    });

    expect(response.statusCode).toBe(500);
    const everything = [response.body, ...logged].join("\n");
    expect(logged.join("\n")).toContain("MessageRejected");
    expect(everything).not.toContain(email);
    expect(everything).not.toContain("Email address is not verified");
  });
});

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mailReplyTo } from "../dist/config/mail-env.js";
import { createMailerAdapter } from "../dist/notify/create-mailer.adapter.js";
import { readEmailConfig } from "../dist/notify/email-config.js";
import {
  recordedMails,
  recordingMailer,
  resetRecordedMails,
} from "../dist/notify/recording-mailer.adapter.js";
import { buildSesMessage } from "../dist/notify/ses-mailer.adapter.js";
import { LEGAL_SENDER_LINE, renderMail2 } from "../dist/notify/template/render-2.js";
import type { Mail2Definition } from "../dist/notify/template/types-2.js";

const SUPPORT = "support@kitcollective.app";
const CONFIG = {
  assetBaseUrl: "https://assets.test/email",
  supportAddress: "hjaelp@example.test",
  legalLine: "Eksempel ApS",
};

const MAIL = {
  to: "samler@example.test",
  subject: "Emne",
  preheader: "Forhåndsvisning",
  html: "<p>Hej</p>",
  text: "Hej",
};

const DEFINITION: Mail2Definition<null> = {
  headline: "login-code",
  subject: () => "Emne",
  preheader: () => "Forhåndsvisning",
  supportingLine: () => "Støttelinje",
  underRail: () => ({ kind: "none" }),
  reasonLine: "Du får denne mail, fordi nogen bad om en kode.",
};

const SAVED = { replyTo: process.env.MAIL_REPLY_TO, from: process.env.SES_FROM };

beforeEach(() => {
  delete process.env.MAIL_REPLY_TO;
  process.env.SES_FROM = "hello@kitcollective.app";
  resetRecordedMails();
});

afterEach(() => {
  for (const [key, value] of [
    ["MAIL_REPLY_TO", SAVED.replyTo],
    ["SES_FROM", SAVED.from],
  ] as const) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("MAIL_REPLY_TO", () => {
  it("is absent when unset or blank", () => {
    expect(mailReplyTo()).toBeUndefined();
    process.env.MAIL_REPLY_TO = "   ";
    expect(mailReplyTo()).toBeUndefined();
  });

  it("is the trimmed address when set", () => {
    process.env.MAIL_REPLY_TO = ` ${SUPPORT} `;
    expect(mailReplyTo()).toBe(SUPPORT);
  });

  it.each(["support", "support@", "@kitcollective.app", "a b@kitcollective.app", "a@b@c.app"])(
    "refuses the malformed value %j with a clear error",
    (value) => {
      process.env.MAIL_REPLY_TO = value;
      expect(() => mailReplyTo()).toThrow(/MAIL_REPLY_TO must be an e-mail address/);
    },
  );

  it("is checked when the mailer is created, so a bad value stops startup", () => {
    process.env.MAIL_REPLY_TO = "not-an-address";
    expect(() => createMailerAdapter()).toThrow(/MAIL_REPLY_TO/);
  });
});

describe("Reply-To on the sent message", () => {
  it("the SES message carries Reply-To when configured", () => {
    process.env.MAIL_REPLY_TO = SUPPORT;
    const message = buildSesMessage(MAIL);
    expect(message.ReplyToAddresses).toEqual([SUPPORT]);
    expect(message.Source).toBe("hello@kitcollective.app");
    expect(message.Destination.ToAddresses).toEqual([MAIL.to]);
  });

  it("the SES message has no Reply-To when unset", () => {
    const message = buildSesMessage(MAIL);
    expect("ReplyToAddresses" in message).toBe(false);
  });

  it("the recording adapter stamps Reply-To the same way", async () => {
    process.env.MAIL_REPLY_TO = SUPPORT;
    await recordingMailer.send(MAIL);
    expect(recordedMails[0]?.replyTo).toBe(SUPPORT);
    resetRecordedMails();
    delete process.env.MAIL_REPLY_TO;
    await recordingMailer.send(MAIL);
    expect(recordedMails[0]?.replyTo).toBeUndefined();
  });
});

describe("support address in the Email 2.0 footer", () => {
  const withReplyTo = { ...CONFIG, replyTo: SUPPORT };

  it("shows a plain mailto link under the legal line, in HTML and text", () => {
    const mail = renderMail2(DEFINITION, null, withReplyTo);
    expect(mail.html).toContain(`<a class="c-secondary" href="mailto:${SUPPORT}"`);
    expect(mail.html.indexOf(LEGAL_SENDER_LINE + "</div>")).toBeLessThan(
      mail.html.indexOf(`mailto:${SUPPORT}`),
    );
    expect(mail.text.endsWith(`${LEGAL_SENDER_LINE}\n${SUPPORT}`)).toBe(true);
  });

  it("takes its colour from the scheme classes, so dark mode recolours it", () => {
    const mail = renderMail2(DEFINITION, null, withReplyTo);
    const link = mail.html.match(/<a class="c-secondary" href="mailto:[^>]*>/)?.[0] ?? "";
    expect(link).toContain("color:");
    expect(mail.html).toMatch(/\.c-secondary\{color:[^}]*!important\}/);
  });

  it("shows nothing when unset", () => {
    const mail = renderMail2(DEFINITION, null, CONFIG);
    expect(mail.html).not.toContain("mailto:");
    expect(mail.text.endsWith(LEGAL_SENDER_LINE)).toBe(true);
  });

  it("reads the address from MAIL_REPLY_TO by default", () => {
    process.env.MAIL_REPLY_TO = SUPPORT;
    expect(readEmailConfig().replyTo).toBe(SUPPORT);
    delete process.env.MAIL_REPLY_TO;
    expect(readEmailConfig().replyTo).toBeUndefined();
  });
});

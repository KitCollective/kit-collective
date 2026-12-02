import { mailReplyTo } from "../config/mail-env.js";
import type { MailerAdapter, OutboundMail } from "./mailer.adapter.js";

/** The message in the shape SES `SendEmail` takes. Reply-To is present only when configured. */
export type SesMessage = {
  Source: string;
  Destination: { ToAddresses: string[] };
  ReplyToAddresses?: string[];
  Message: {
    Subject: { Data: string; Charset: "UTF-8" };
    Body: { Html: { Data: string; Charset: "UTF-8" }; Text: { Data: string; Charset: "UTF-8" } };
  };
};

export function buildSesMessage(mail: OutboundMail): SesMessage {
  const from = process.env.SES_FROM?.trim();
  if (!from) {
    throw new Error("SES_FROM is required for the SES mailer");
  }
  const replyTo = mailReplyTo();
  return {
    Source: from,
    Destination: { ToAddresses: [mail.to] },
    ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
    Message: {
      Subject: { Data: mail.subject, Charset: "UTF-8" },
      Body: {
        Html: { Data: mail.html, Charset: "UTF-8" },
        Text: { Data: mail.text, Charset: "UTF-8" },
      },
    },
  };
}

/**
 * SES adapter owned by Notify. Identity must not import this file.
 * Live send lands when SES_FROM and AWS credentials are in the lane environment.
 */
export class SesMailerAdapter implements MailerAdapter {
  async send(mail: OutboundMail): Promise<void> {
    buildSesMessage(mail);
    throw new Error("SES send is not wired without AWS credentials in this lane");
  }
}

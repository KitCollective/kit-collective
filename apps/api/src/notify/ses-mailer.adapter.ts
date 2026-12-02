import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import { Logger } from "@nestjs/common";
import { mailReplyTo, requireSesEnv } from "../config/mail-env.js";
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

/** A sign-in request waits on this, so a hanging SES call is given up on. Covers the SDK retries. */
const SEND_TIMEOUT_MS = 10_000;

/** The one method of `SESClient` the adapter calls, so a test can stand in for the network. */
export type SesClient = {
  send(command: SendEmailCommand, options: { abortSignal: AbortSignal }): Promise<unknown>;
};

/**
 * A send SES did not accept. An AWS error message can quote the recipient's address, so only the
 * error code, HTTP status and request id are kept, and the original is not attached as a cause.
 */
export class SesSendError extends Error {
  override readonly name = "SesSendError";

  constructor(error: unknown) {
    super(`SES did not accept the mail (${describeFailure(error)}).`);
  }
}

function describeFailure(error: unknown): string {
  if (!(error instanceof Error)) {
    return "unknown error";
  }
  const code = /^\w{1,64}$/.test(error.name) ? error.name : "unknown error";
  // SAFETY: AWS SDK service errors carry `$metadata`; both fields are optional and checked below.
  const { httpStatusCode, requestId } =
    (error as { $metadata?: { httpStatusCode?: number; requestId?: string } }).$metadata ?? {};
  return [code, httpStatusCode && `HTTP ${httpStatusCode}`, requestId && `request ${requestId}`]
    .filter(Boolean)
    .join(", ");
}

/**
 * SES adapter owned by Notify. Identity must not import this file.
 * Credentials come from the standard AWS environment chain.
 */
export class SesMailerAdapter implements MailerAdapter {
  private readonly logger = new Logger(SesMailerAdapter.name);
  private readonly client: SesClient;

  constructor(client?: SesClient) {
    const { region } = requireSesEnv();
    this.client = client ?? new SESClient({ region });
  }

  async send(mail: OutboundMail): Promise<void> {
    const command = new SendEmailCommand(buildSesMessage(mail));
    try {
      await this.client.send(command, { abortSignal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    } catch (error) {
      const failure = new SesSendError(error);
      // Some callers swallow the failure and log only its name, so the reason is logged here.
      this.logger.warn(failure.message);
      throw failure;
    }
  }
}

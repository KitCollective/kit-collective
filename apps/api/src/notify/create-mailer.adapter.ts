import { mailReplyTo } from "../config/mail-env.js";
import type { MailerAdapter } from "./mailer.adapter.js";
import { recordingMailer } from "./recording-mailer.adapter.js";
import { SesMailerAdapter } from "./ses-mailer.adapter.js";

export function createMailerAdapter(): MailerAdapter {
  // Read once at startup so a malformed MAIL_REPLY_TO stops the process before any mail is sent.
  mailReplyTo();
  if (process.env.MAILER_ADAPTER === "ses") {
    return new SesMailerAdapter();
  }
  return recordingMailer;
}

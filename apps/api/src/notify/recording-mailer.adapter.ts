import { mailReplyTo } from "../config/mail-env.js";
import type { MailerAdapter, OutboundMail } from "./mailer.adapter.js";

export const recordedMails: OutboundMail[] = [];

export function resetRecordedMails(): void {
  recordedMails.length = 0;
}

export class RecordingMailerAdapter implements MailerAdapter {
  async send(mail: OutboundMail): Promise<void> {
    const replyTo = mailReplyTo();
    recordedMails.push(replyTo ? { ...mail, replyTo } : mail);
  }
}

export const recordingMailer = new RecordingMailerAdapter();

/** One finished mail. Notify builds it; an adapter only delivers it. */
export type OutboundMail = {
  to: string;
  subject: string;
  preheader: string;
  html: string;
  text: string;
  /** Where a reply goes. Set by the adapter from `MAIL_REPLY_TO`; absent when unset. */
  replyTo?: string;
};

export interface MailerAdapter {
  send(mail: OutboundMail): Promise<void>;
}

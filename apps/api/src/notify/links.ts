import { Logger } from "@nestjs/common";
import { requireBetterAuthUrl } from "../config/better-auth-env.js";

/**
 * The button targets of the mails, on the product domain. Every path carries opaque ids only: no
 * handle, amount or address. The app resolves exactly these paths (KIT-518,
 * `apps/mobile/src/links/mail-link.ts`), so a path changed here must change there.
 */
const DEFAULT_APP_LINK_BASE_URL = "https://kitcollective.app";

function linkBase(): string {
  const base = (process.env.APP_LINK_BASE_URL?.trim() || DEFAULT_APP_LINK_BASE_URL).replace(
    /\/$/,
    "",
  );
  if (!base.startsWith("https://")) {
    throw new Error("APP_LINK_BASE_URL must be an https:// URL.");
  }
  return base;
}

export const appLink = {
  /** The Conversation. */
  conversation: (conversationId: string) => `${linkBase()}/c/${conversationId}`,
  /** The Conversation, scrolled to one Bud. */
  conversationAtBid: (conversationId: string, messageId: string) =>
    `${linkBase()}/c/${conversationId}/m/${messageId}`,
  /** One UserJersey of another Collector. */
  jersey: (userJerseyId: string) => `${linkBase()}/j/${userJerseyId}`,
  /** Send bud for one UserJersey. */
  sendBid: (userJerseyId: string) => `${linkBase()}/j/${userJerseyId}/bud`,
};

/**
 * Where Admin answers, for mails to Staff. `ADMIN_BASE_URL`, or else the origin the Admin verify
 * and reset mails already use (`BETTER_AUTH_URL`).
 */
function adminBase(): string {
  return (process.env.ADMIN_BASE_URL?.trim() || requireBetterAuthUrl()).replace(/\/$/, "");
}

export const adminLink = {
  /** One report in the Admin report drill. */
  report: (reportId: string) => `${adminBase()}/collectors/reports/${reportId}`,
};

const logger = new Logger("MailLinks");
let warnedAboutWebBase = false;
const LOCAL_WEB_BASE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Where the public site (`apps/web`) answers. `WEB_BASE_URL` has no default: the canonical domain
 * is not decided, and a guessed one would put dead links in mails. Undefined when it is unset or
 * not an https URL (http only on this machine), and the key is named in the log once.
 */
export function webBaseUrl(): string | undefined {
  const base = process.env.WEB_BASE_URL?.trim().replace(/\/+$/, "");
  if (base && (base.startsWith("https://") || LOCAL_WEB_BASE.test(base))) {
    return base;
  }
  if (!warnedAboutWebBase) {
    warnedAboutWebBase = true;
    logger.warn("WEB_BASE_URL is not set to an https:// URL; no confirmation mail is sent.");
  }
  return undefined;
}

export const webLink = {
  /** The confirm page. The token rides in the fragment, which never reaches a server log. */
  newsletterConfirm: (base: string, token: string) => `${base}/nyhedsbrev/bekraeft#${token}`,
  page: (base: string, path: string) => `${base}${path}`,
};

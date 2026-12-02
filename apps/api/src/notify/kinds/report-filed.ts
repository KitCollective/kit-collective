import { esc } from "../template/escape.js";
import type { RenderedMail } from "../template/types.js";

export type ReportFiledMailData = { reportUrl: string; reason: string | null; filedAt: Date };

const FILED_AT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

/**
 * To Staff, in English like Admin: what was reported, when, and where to read it. It names no
 * Collector, so a forwarded or leaked mail says nothing about who reported whom. Not a Collector
 * mail, so it does not use the e-mail lock's template.
 */
export function reportFiledMail({ reportUrl, reason, filedAt }: ReportFiledMailData): RenderedMail {
  const why = reason?.trim() ? `Reason: ${reason.trim()}` : "No reason given.";
  const when = `Filed ${FILED_AT.format(filedAt)} UTC.`;
  const lead = "A collector filed a report in the app.";
  return {
    subject: "New report in KitCollective",
    preheader: why,
    text: [lead, when, why, "", `Open it in Admin: ${reportUrl}`].join("\n"),
    html: `<!doctype html><html lang="en"><body><p>${esc(lead)}</p><p>${esc(when)}</p><p>${esc(why)}</p><p><a href="${esc(reportUrl)}">Open it in Admin</a></p></body></html>`,
  };
}

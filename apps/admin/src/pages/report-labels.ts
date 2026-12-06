import type { AdminReportRow, ReportStatus } from "@kit/api-contract";

export function formatReportStatus(status: ReportStatus): string {
  switch (status) {
    case "open":
      return "Open";
    case "actioned":
      return "Actioned";
    case "dismissed":
      return "Dismissed";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** A Collector in a report: their handle, or "Deleted collector" once their account is gone. */
export function reportPartyName(party: AdminReportRow["reporter"]): string {
  return party.handle ? `@${party.handle}` : "Deleted collector";
}

/** The name a report's row or link has for a screen reader: who filed it and why. */
export function reportName(report: AdminReportRow): string {
  return `Report from ${reportPartyName(report.reporter)}: ${report.reason ?? "no reason"}`;
}

type ReportJerseyRow = NonNullable<NonNullable<AdminReportRow["userJersey"]>["row"]>;

/** A reported jersey in one line: club or national team, season and type. */
export function reportJerseyLabel(row: ReportJerseyRow): string {
  return `${row.clubLabel || "—"} · ${row.seasonLabel} · ${row.type}`;
}

/** Where a report came from, in words, when it names no jersey. */
export function reportOrigin(report: AdminReportRow): string {
  if (report.userJersey) {
    return report.userJersey.row ? reportJerseyLabel(report.userJersey.row) : "Jersey removed";
  }
  return report.conversationId ? "Conversation" : "Profile";
}

/** An ISO date and time to the minute, as Admin writes dates (Admin 2.0 · 5, Cell types). */
export function isoMinute(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

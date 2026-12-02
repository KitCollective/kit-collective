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
  return `Open report from ${reportPartyName(report.reporter)}: ${report.reason ?? "no reason"}`;
}

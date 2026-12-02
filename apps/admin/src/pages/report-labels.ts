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

/** The name a report's row or link has for a screen reader: who filed it and why. */
export function reportName(report: AdminReportRow): string {
  return `Open report from @${report.reporter.handle}: ${report.reason ?? "no reason"}`;
}

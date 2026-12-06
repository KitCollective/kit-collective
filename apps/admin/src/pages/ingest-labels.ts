import type { AdminIngestJobRow } from "@kit/api-contract";
import type { IngestItemStatus, IngestJobStatus } from "@kit/domain";

export function formatIngestJobStatus(status: IngestJobStatus): string {
  switch (status) {
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "paused":
      return "Paused";
    case "paused_blocked":
      return "Paused (blocked)";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function formatIngestItemStatus(status: IngestItemStatus): string {
  switch (status) {
    case "pending":
      return "pending";
    case "fetching":
      return "fetching";
    case "fetched":
      return "fetched";
    case "parsing":
      return "parsing";
    case "validated":
      return "done";
    case "quarantined":
      return "quarantined";
    case "failed":
      return "failed";
    case "skipped":
      return "skipped";
    case "cancelled":
      return "cancelled";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** What a job covers, in words. */
export function formatIngestScope(scope: AdminIngestJobRow["scope"]): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  switch (scope.kind) {
    case "url":
      return scope.url ?? "One page";
    case "urls":
      return count(scope.urls?.length ?? 0, "page", "pages");
    case "clubs":
      return count(scope.orgIds?.length ?? 0, "club", "clubs");
    case "season_range":
      return `Seasons ${scope.from ?? "?"} to ${scope.to ?? "?"}`;
    default: {
      const exhaustive: never = scope.kind;
      return exhaustive;
    }
  }
}

/** Items by state in one line, in the order a page moves through them. */
export function formatIngestItems(row: AdminIngestJobRow): string {
  const order: IngestItemStatus[] = [
    "validated",
    "pending",
    "fetching",
    "fetched",
    "parsing",
    "quarantined",
    "failed",
    "skipped",
    "cancelled",
  ];
  const parts = order.flatMap((status) => {
    const n = row.items[status];
    return n ? [`${n} ${formatIngestItemStatus(status)}`] : [];
  });
  return parts.length > 0 ? parts.join(", ") : "No pages";
}

export function formatIngestCredits(row: AdminIngestJobRow): string {
  return row.maxCredits === null ? `${row.creditsUsed}` : `${row.creditsUsed} of ${row.maxCredits}`;
}

/** Who asked for the job: the signed API, or the Staff account that started it from Admin. */
export function formatIngestRequester(
  row: Pick<AdminIngestJobRow, "requestedBy" | "requestedByEmail">,
): string {
  if (row.requestedBy === null) {
    return "—";
  }
  if (row.requestedBy === "ingest-api") {
    return "Signed API";
  }
  return row.requestedByEmail ?? "Deleted Staff";
}

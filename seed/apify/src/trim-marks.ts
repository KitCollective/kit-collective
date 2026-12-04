import { catalogMark, type Db } from "@kit/db";
import { asc, inArray } from "drizzle-orm";
import { type MarkSize, type MarkTrimSkipReason, trimMark } from "./mark-trim.js";

/** Where existing marks live: the lane bucket, read and (only with `write`) written back. */
export interface MarkObjectStore {
  getObject(key: string): Promise<Uint8Array | undefined>;
  putObject(key: string, bytes: Uint8Array): Promise<void>;
}

export type MarkEntityType = "club" | "league" | "honour" | "national_team";

export type TrimMarksRow =
  | {
      objectKey: string;
      entityTypes: MarkEntityType[];
      status: "trimmed" | "would_trim";
      before: MarkSize;
      after: MarkSize;
      bytesBefore: number;
      bytesAfter: number;
    }
  | {
      objectKey: string;
      entityTypes: MarkEntityType[];
      status: "skipped";
      reason: MarkTrimSkipReason | "missing_object" | "read_failed";
      before?: MarkSize;
    };

export interface TrimMarksReport {
  write: boolean;
  rows: TrimMarksRow[];
  totals: { marks: number; trimmed: number; skipped: Record<string, number> };
}

/**
 * Trims every existing mark with the same function the seed uses when it stores a mark.
 * A mark key shared by several rows (an honour trophy) is visited once. Without `write`
 * nothing is written: the report says what would change.
 */
export async function trimExistingMarks(options: {
  db: Db;
  store: MarkObjectStore;
  write: boolean;
  entityTypes?: MarkEntityType[];
  onRow?: (row: TrimMarksRow) => void;
}): Promise<TrimMarksReport> {
  const query = options.db
    .select({ entityType: catalogMark.entityType, objectKey: catalogMark.objectKey })
    .from(catalogMark);
  const rows = await (options.entityTypes?.length
    ? query.where(inArray(catalogMark.entityType, options.entityTypes))
    : query
  ).orderBy(asc(catalogMark.entityType), asc(catalogMark.objectKey));

  const byKey = new Map<string, MarkEntityType[]>();
  for (const row of rows) {
    const types = byKey.get(row.objectKey) ?? [];
    if (!types.includes(row.entityType)) {
      types.push(row.entityType);
    }
    byKey.set(row.objectKey, types);
  }

  const report: TrimMarksReport = {
    write: options.write,
    rows: [],
    totals: { marks: byKey.size, trimmed: 0, skipped: {} },
  };
  const record = (row: TrimMarksRow) => {
    report.rows.push(row);
    if (row.status === "skipped") {
      report.totals.skipped[row.reason] = (report.totals.skipped[row.reason] ?? 0) + 1;
    } else {
      report.totals.trimmed += 1;
    }
    options.onRow?.(row);
  };

  for (const [objectKey, entityTypes] of byKey) {
    let bytes: Uint8Array | undefined;
    try {
      bytes = await options.store.getObject(objectKey);
    } catch {
      record({ objectKey, entityTypes, status: "skipped", reason: "read_failed" });
      continue;
    }
    if (!bytes) {
      record({ objectKey, entityTypes, status: "skipped", reason: "missing_object" });
      continue;
    }
    const result = await trimMark(bytes);
    if (result.kind === "skipped") {
      record({
        objectKey,
        entityTypes,
        status: "skipped",
        reason: result.reason,
        before: result.before,
      });
      continue;
    }
    if (options.write) {
      await options.store.putObject(objectKey, result.bytes);
    }
    record({
      objectKey,
      entityTypes,
      status: options.write ? "trimmed" : "would_trim",
      before: result.before,
      after: result.after,
      bytesBefore: bytes.byteLength,
      bytesAfter: result.bytes.byteLength,
    });
  }
  return report;
}

/** One report line per mark: path, old and new size, or skipped and why. */
export function formatTrimMarksRow(row: TrimMarksRow): string {
  const size = (s?: MarkSize) => (s ? `${s.width}x${s.height}` : "?");
  const types = row.entityTypes.join(",");
  if (row.status === "skipped") {
    return `skipped     ${row.objectKey} [${types}] ${size(row.before)} reason=${row.reason}`;
  }
  return `${row.status.padEnd(11)} ${row.objectKey} [${types}] ${size(row.before)} -> ${size(row.after)} (${row.bytesBefore} -> ${row.bytesAfter} bytes)`;
}

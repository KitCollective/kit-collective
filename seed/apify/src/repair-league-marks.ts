import { catalogMark, type Db, externalId } from "@kit/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { leagueBadgeCdnUrl } from "./catalog-mark-cdn.js";
import { type MarkSize, markBytesToStore } from "./mark-trim.js";
import type { MarkObjectStore } from "./trim-marks.js";
import { TM_SYSTEM } from "./types.js";

export type LeagueMarkRepairRow =
  | {
      leagueCode: string;
      objectKey: string;
      status: "repaired" | "would_repair";
      current?: MarkSize;
      next: MarkSize;
      bytesBefore?: number;
      bytesAfter: number;
    }
  | {
      leagueCode: string;
      objectKey: string;
      status: "skipped";
      reason: "source_missing" | "source_unreadable";
      current?: MarkSize;
    };

export interface LeagueMarkRepairReport {
  write: boolean;
  rows: LeagueMarkRepairRow[];
}

async function sizeOf(bytes: Uint8Array | undefined): Promise<MarkSize | undefined> {
  if (!bytes) {
    return undefined;
  }
  try {
    const { width, height } = await sharp(bytes).metadata();
    return width && height ? { width, height } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * League marks whose object key an honour mark also points at. Before honour marks got
 * keys of their own, the honour backfill stored a competition's tiny logo at the league's
 * key and replaced the league's header logo with it.
 */
async function leaguesSharingKeyWithHonour(
  db: Db,
): Promise<Array<{ leagueCode: string; objectKey: string }>> {
  const honourKeys = db
    .selectDistinct({ objectKey: catalogMark.objectKey })
    .from(catalogMark)
    .where(eq(catalogMark.entityType, "honour"));
  const rows = await db
    .select({ leagueCode: externalId.value, objectKey: catalogMark.objectKey })
    .from(catalogMark)
    .innerJoin(
      externalId,
      and(
        eq(externalId.entityType, "league"),
        eq(externalId.entityId, catalogMark.entityId),
        eq(externalId.system, TM_SYSTEM),
      ),
    )
    .where(and(eq(catalogMark.entityType, "league"), inArray(catalogMark.objectKey, honourKeys)))
    .orderBy(asc(catalogMark.objectKey));
  return rows;
}

/**
 * Puts the real header logo back for every league whose mark an honour overwrote: fetched
 * from the same CDN URL the league backfill uses and trimmed the way every stored mark is.
 * Without `write` nothing is written: the report says what would change. With `write`, `backupOriginal` runs for each mark before it is replaced.
 */
export async function repairLeagueMarks(options: {
  db: Db;
  store: MarkObjectStore;
  fetchCdnBytes: (src: string) => Promise<Uint8Array | undefined>;
  write: boolean;
  backupOriginal?: (objectKey: string, bytes: Uint8Array) => Promise<void>;
  onRow?: (row: LeagueMarkRepairRow) => void;
}): Promise<LeagueMarkRepairReport> {
  if (options.write && !options.backupOriginal) {
    throw new Error("repairLeagueMarks writes only with a backup of the originals");
  }
  const report: LeagueMarkRepairReport = { write: options.write, rows: [] };
  const record = (row: LeagueMarkRepairRow) => {
    report.rows.push(row);
    options.onRow?.(row);
  };

  for (const { leagueCode, objectKey } of await leaguesSharingKeyWithHonour(options.db)) {
    const currentBytes = await options.store.getObject(objectKey);
    const current = await sizeOf(currentBytes);
    const source = await options.fetchCdnBytes(leagueBadgeCdnUrl(leagueCode));
    if (!source) {
      record({ leagueCode, objectKey, status: "skipped", reason: "source_missing", current });
      continue;
    }
    const nextBytes = await markBytesToStore(source);
    const next = await sizeOf(nextBytes);
    if (!next) {
      record({ leagueCode, objectKey, status: "skipped", reason: "source_unreadable", current });
      continue;
    }
    if (options.write) {
      if (currentBytes) {
        await options.backupOriginal?.(objectKey, currentBytes);
      }
      await options.store.putObject(objectKey, nextBytes);
    }
    record({
      leagueCode,
      objectKey,
      status: options.write ? "repaired" : "would_repair",
      current,
      next,
      bytesBefore: currentBytes?.byteLength,
      bytesAfter: nextBytes.byteLength,
    });
  }
  return report;
}

/** One report line per affected league: key, current and new size, or skipped and why. */
export function formatLeagueMarkRepairRow(row: LeagueMarkRepairRow): string {
  const size = (s?: MarkSize) => (s ? `${s.width}x${s.height}` : "missing");
  const head = `${row.status.padEnd(12)} ${row.leagueCode.padEnd(5)} ${row.objectKey}`;
  if (row.status === "skipped") {
    return `${head} ${size(row.current)} reason=${row.reason}`;
  }
  return `${head} ${size(row.current)} -> ${size(row.next)} (${row.bytesBefore ?? 0} -> ${row.bytesAfter} bytes)`;
}

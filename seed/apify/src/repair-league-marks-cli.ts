import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createDb, SEED_CREATE_DB_OPTIONS } from "@kit/db";
import { formatLeagueMarkRepairRow, repairLeagueMarks } from "./repair-league-marks.js";
import { resolveFetchAdapter } from "./resolve-fetch-adapter.js";
import { createR2MarkStore } from "./trim-marks-cli.js";

export interface RepairLeagueMarksCliArgs {
  databaseUrl: string;
  write: boolean;
  backupDir?: string;
}

export const REPAIR_LEAGUE_MARKS_USAGE =
  "Usage: repair-league-marks --database-url <url> [--write --backup-dir <dir>]\n" +
  "Dry-run by default. --write needs --backup-dir, where each replaced mark is saved first.\n" +
  "Reads R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (Cloudflare R2 only).";

export function parseRepairLeagueMarksArgs(argv: string[]): RepairLeagueMarksCliArgs {
  let databaseUrl = "";
  let write = false;
  let backupDir: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write") {
      write = true;
    } else if (arg === "--database-url") {
      databaseUrl = argv[++i] ?? "";
    } else if (arg === "--backup-dir") {
      backupDir = argv[++i] || undefined;
    } else if (arg !== "--") {
      throw new Error(`Unknown argument ${arg}\n${REPAIR_LEAGUE_MARKS_USAGE}`);
    }
  }
  if (!databaseUrl) {
    throw new Error(`--database-url is required\n${REPAIR_LEAGUE_MARKS_USAGE}`);
  }
  if (write && !backupDir) {
    throw new Error(`--write needs --backup-dir\n${REPAIR_LEAGUE_MARKS_USAGE}`);
  }
  return { databaseUrl, write, backupDir };
}

function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

export async function runRepairLeagueMarksCli(argv: string[]): Promise<void> {
  const args = parseRepairLeagueMarksArgs(argv);
  const { bucket, store } = createR2MarkStore();
  const resolved = await resolveFetchAdapter();
  const fetcher = resolved.catalogMarks;
  if (!fetcher) {
    await resolved.close?.();
    throw new Error(
      "repair-league-marks needs the Transfermarkt HTML transport. Unset SEED_FETCH=apify and SEED_APIFY_FIXTURE.",
    );
  }
  const database = new URL(args.databaseUrl).pathname.replace(/^\//, "");
  print(
    `repair-league-marks ${args.write ? "WRITE" : "dry-run"} bucket=${bucket} database=${database}${
      args.backupDir ? ` backup=${args.backupDir}` : ""
    }`,
  );
  const backupDir = args.backupDir;
  const { db, pool } = createDb(args.databaseUrl, SEED_CREATE_DB_OPTIONS);
  try {
    const report = await repairLeagueMarks({
      db,
      store,
      fetchCdnBytes: (src) => fetcher.fetchCdnBytes(src),
      write: args.write,
      backupOriginal: backupDir
        ? async (objectKey, bytes) => {
            const file = path.join(backupDir, objectKey);
            await mkdir(path.dirname(file), { recursive: true });
            await writeFile(file, bytes);
          }
        : undefined,
      onRow: (row) => print(formatLeagueMarkRepairRow(row)),
    });
    const changed = report.rows.filter((row) => row.status !== "skipped").length;
    print(
      `total leagues=${report.rows.length} ${args.write ? "repaired" : "would_repair"}=${changed} skipped=${
        report.rows.length - changed
      }${args.write ? "" : " (dry-run: nothing written)"}`,
    );
  } finally {
    await pool.end();
    await resolved.close?.();
  }
}

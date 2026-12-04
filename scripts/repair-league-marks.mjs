#!/usr/bin/env node
/**
 * One-off: put the real header logo back for every league whose mark the honour backfill
 * overwrote with a competition's tiny 17×17 logo (seed/apify/src/repair-league-marks.ts).
 *
 *   pnpm --filter @kit/seed-apify build
 *   node scripts/repair-league-marks.mjs --database-url <url> [--write --backup-dir <dir>]
 *
 * Dry-run by default: prints per affected league its key, current and new size, and writes
 * nothing. Only `--write` puts the trimmed header logo back, after saving each original under
 * `--backup-dir`. Reads R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY
 * (Cloudflare R2 only) and fetches from the Transfermarkt image CDN like the league backfill.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const entry = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../seed/apify/dist/repair-league-marks-cli.js",
);
if (!existsSync(entry)) {
  console.error("Build seed/apify first: pnpm --filter @kit/seed-apify build");
  process.exit(1);
}

const { runRepairLeagueMarksCli } = await import(pathToFileURL(entry).href);
try {
  await runRepairLeagueMarksCli(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

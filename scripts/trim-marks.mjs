#!/usr/bin/env node
/**
 * One-off: trim the transparent margin of every existing catalog mark in a lane's R2 bucket,
 * with the same function the seed uses when it stores a mark (seed/apify/src/mark-trim.ts).
 *
 *   pnpm --filter @kit/seed-apify build
 *   node scripts/trim-marks.mjs --database-url <url> [--type club,league] [--write]
 *
 * Dry-run by default: prints per mark its path, old and new size, or skipped and why, and
 * writes nothing. Only `--write` puts trimmed marks back. Reads R2_ENDPOINT, R2_BUCKET,
 * R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (Cloudflare R2 only).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const entry = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../seed/apify/dist/trim-marks-cli.js",
);
if (!existsSync(entry)) {
  console.error("Build seed/apify first: pnpm --filter @kit/seed-apify build");
  process.exit(1);
}

const { runTrimMarksCli } = await import(pathToFileURL(entry).href);
try {
  await runTrimMarksCli(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

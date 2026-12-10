#!/usr/bin/env node
/**
 * The Hook log report (ops/02): per hook and event, the allows, denials and `no-verdict` lines of
 * one ISO week from one machine's Hook log, and the median and 95th percentile (nearest rank) of
 * `ms` over allows and denials. Read-only. It never prints a line's `command` or `reason`.
 *
 * Usage:
 *   node scripts/hook-log-report.mjs [--week <YYYY-Www>] [--json] [--dir <folder>]
 *
 * Without --week: the last full week before now. Without --dir: KC_HOOK_LOG_DIR, else
 * ~/.kc/hook-log/. The week is Monday 00:00 to Sunday 24:00 in Copenhagen time; day-file names
 * only choose which files are opened (the week's days and one day either side).
 * Exit: 0 printed (also with no data), 2 usage error.
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  lastFullWeek,
  parseWeek,
  readWeek,
  renderText,
  UsageError,
} from "./lib/hook-log-report.mjs";

const USAGE =
  "usage: node scripts/hook-log-report.mjs [--week <YYYY-Www>] [--json] [--dir <folder>]";

const OPTIONS = {
  week: { type: "string" },
  json: { type: "boolean" },
  dir: { type: "string" },
};

function parse(argv) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: false, strict: true })
      .values;
  } catch (error) {
    throw new UsageError(error.message);
  }
}

/**
 * @param {{ argv: string[], env?: Record<string, string | undefined>, home?: string, now?: Date }} input
 * @returns {{ code: number, stdout: string, stderr: string }}
 */
export function run({ argv, env = process.env, home = homedir(), now = new Date() }) {
  try {
    const values = parse(argv);
    const week = values.week === undefined ? lastFullWeek(now) : parseWeek(values.week);
    const dir = resolve(values.dir ?? (env.KC_HOOK_LOG_DIR || join(home, ".kc", "hook-log")));
    const { rows, unreadable, lines } = readWeek(dir, week);
    const report = {
      week: week.name,
      from: week.from,
      to: week.to,
      dir,
      folderFound: existsSync(dir),
      noData: rows.length === 0,
      lines,
      rows,
      unreadable,
    };
    const text = values.json ? JSON.stringify(report, null, 2) : renderText(report);
    return { code: 0, stdout: `${text}\n`, stderr: "" };
  } catch (error) {
    if (!(error instanceof UsageError)) {
      throw error;
    }
    return { code: 2, stdout: "", stderr: `hook-log-report: ${error.message}\n${USAGE}\n` };
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = run({ argv: process.argv.slice(2) });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

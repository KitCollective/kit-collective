#!/usr/bin/env node
/**
 * Prints how much governing text a mobile UI ticket and an API ticket carry, and what this
 * project's session logs show sessions actually read of it (harness-v2/01). Fails no build: it
 * always exits 0.
 *
 * Usage: node scripts/context-budget.mjs [--root <repo>] [--logs <claude projects dir>] [--project <name>]
 */
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CASES,
  findSessionLogs,
  formatReport,
  measureCases,
  readSessions,
} from "./lib/context-budget.mjs";

function option(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1];
}

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(option("--root", repo));
const logsDir = option("--logs", join(homedir(), ".claude", "projects"));
const project = option("--project", "kit-collective");

try {
  const cases = measureCases(root, CASES);
  const docs = [...new Set(CASES.flatMap((c) => c.documents.map((doc) => doc.path)))];
  const logFiles = findSessionLogs(logsDir, project);
  const skillSize = (path) => {
    try {
      return statSync(join(root, path)).size;
    } catch {
      return 0;
    }
  };
  const sessions = readSessions(logFiles, docs, skillSize);
  console.log(
    formatReport({
      cases,
      sessions,
      logFiles: logFiles.length,
      logsDir: logsDir.replace(homedir(), "~").replaceAll("\\", "/"),
    }),
  );
} catch (error) {
  console.log(
    `context-budget: could not measure (${error.message}). Exiting 0: this report fails no build.`,
  );
}

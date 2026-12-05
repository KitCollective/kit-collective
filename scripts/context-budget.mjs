#!/usr/bin/env node
/**
 * Prints how much governing text a mobile UI ticket and an API ticket carry, and what this
 * project's session logs show sessions actually read of it (harness-v2/01). Fails no build: it
 * always exits 0.
 *
 * Usage: node scripts/context-budget.mjs [--root <repo>] [--logs <claude projects dir>] [--project <name>]
 *   --json        print this machine's sessions as numbers only, to merge on another machine
 *   --add <file>  merge a --json file from another machine (repeatable)
 */
import { readFileSync, statSync } from "node:fs";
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
  const sessions = readSessions(logFiles, docs, skillSize).map(({ chars, areas }) => ({
    chars,
    areas: [...areas],
  }));
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ logFiles: logFiles.length, sessions }));
    process.exit(0);
  }
  const added = process.argv
    .flatMap((arg, i) => (arg === "--add" ? [process.argv[i + 1]] : []))
    .map((file) => JSON.parse(readFileSync(file, "utf8")));
  // A Skill call on a machine whose checkout lacks the file is logged as 0: size it from this checkout.
  for (const machine of added) {
    for (const session of machine.sessions) {
      for (const [path, chars] of Object.entries(session.chars)) {
        if (chars === 0) session.chars[path] = skillSize(path);
      }
      sessions.push(session);
    }
  }
  console.log(
    formatReport({
      cases,
      sessions: sessions.map((s) => ({ ...s, areas: new Set(s.areas) })),
      machines: 1 + added.length,
      logFiles: added.reduce((sum, machine) => sum + machine.logFiles, logFiles.length),
      logsDir: logsDir.replace(homedir(), "~").replaceAll("\\", "/"),
    }),
  );
} catch (error) {
  console.log(
    `context-budget: could not measure (${error.message}). Exiting 0: this report fails no build.`,
  );
}

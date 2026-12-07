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
import { readFileSync } from "node:fs";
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

/** The value after a flag; a flag given without one is an error the report catches. */
function option(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`${name} needs a value`);
  return value;
}

try {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const root = resolve(option("--root", repo));
  const logsDir = option("--logs", join(homedir(), ".claude", "projects"));
  const project = option("--project", "kit-collective");
  const cases = measureCases(root, CASES);
  const docs = [...new Set(CASES.flatMap((c) => c.documents.map((doc) => doc.path)))];
  // A Skill call loads the file: size it in characters, as the instruction side is sized.
  const skillSize = (path) => {
    try {
      return readFileSync(join(root, path), "utf8").length;
    } catch {
      return 0;
    }
  };
  const local = readSessions(findSessionLogs(logsDir, project), docs, { project, skillSize });
  const sessions = local.sessions.map(({ chars, areas, unsized }) => ({
    chars,
    areas: [...areas],
    unsized,
  }));
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ logFiles: local.logFiles, sessions }));
    process.exit(0);
  }
  const added = process.argv
    .flatMap((arg, i) => (arg === "--add" ? [process.argv[i + 1]] : []))
    .map((file) => {
      if (file === undefined || file.startsWith("--")) throw new Error("--add needs a value");
      return JSON.parse(readFileSync(file, "utf8"));
    });
  // A Skill call another machine could not size (its checkout lacks the file) is sized from this checkout.
  for (const machine of added) {
    for (const session of machine.sessions) {
      for (const path of session.unsized ?? []) {
        session.chars[path] = (session.chars[path] ?? 0) + skillSize(path);
      }
      sessions.push(session);
    }
  }
  console.log(
    formatReport({
      cases,
      sessions: sessions.map((s) => ({ ...s, areas: new Set(s.areas) })),
      machines: 1 + added.length,
      logFiles: added.reduce((sum, machine) => sum + machine.logFiles, local.logFiles),
      logsDir: logsDir.replace(homedir(), "~").replaceAll("\\", "/"),
    }),
  );
} catch (error) {
  console.log(
    `context-budget: could not measure (${error.message}). Exiting 0: this report fails no build.`,
  );
}

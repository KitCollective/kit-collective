#!/usr/bin/env node
/**
 * Which CI work a change needs, from the same `checks` table `verify.mjs` reads locally, so CI and
 * a developer's machine never disagree about what a change touches.
 *
 * Usage: node scripts/select-checks.mjs (--all | --base <ref>) [--github-output <file>]
 * Prints the selection as JSON. With --github-output it also appends `name=value` lines for the
 * workflow. Fails (exit 2) rather than selecting nothing when the diff cannot be read.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertRef, changedFiles } from "./lib/git-files.mjs";
import { suitesFor, validateChecks } from "./lib/verify.mjs";

/** The API suite has its own sharded job; every other package suite runs in one Turbo job. */
const SHARDED_PACKAGE = "@kit/api";

/**
 * @param {string[] | null} changed files of the diff; null selects everything
 * @param {{ suites: object[], globalPaths?: string[], ignoredPaths?: string[] }} checks
 */
export function selectChecks(changed, checks) {
  const picked = suitesFor(changed, checks.suites, checks.globalPaths, checks.ignoredPaths);
  const has = (id) => picked.some((suite) => suite.id === id);
  const filters = picked
    .filter((suite) => suite.package && suite.package !== SHARDED_PACKAGE)
    .map((suite) => `--filter=${suite.package}`);
  return {
    suites: picked.map((suite) => suite.id),
    typecheck: has("typecheck"),
    factory: has("factory-scripts"),
    optio: has("optio"),
    packages: filters.join(" "),
    api: has("api"),
    image: has("api-image"),
  };
}

function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const base = value("--base");
  if (!argv.includes("--all") && !base) {
    throw new Error("pass --all or --base <ref>");
  }
  const { checks } = JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8"));
  const problems = validateChecks(checks);
  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }
  const changed = argv.includes("--all")
    ? null
    : changedFiles(`${assertRef(base)}...HEAD`, { cwd: root });
  const selection = selectChecks(changed, checks);
  const output = value("--github-output");
  if (output) {
    const lines = Object.entries(selection)
      .filter(([name]) => name !== "suites")
      .map(([name, v]) => `${name}=${v}`);
    appendFileSync(output, `${lines.join("\n")}\n`);
  }
  process.stdout.write(`${JSON.stringify(selection, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`select-checks: ${error.message}\n`);
    process.exit(2);
  }
}

#!/usr/bin/env node
/**
 * Every ratchet and its tests, found by name rather than listed: a new `scripts/check-*.mjs` or
 * `*.test.mjs` runs in CI without an edit to the workflow, and none can be left out by accident.
 *
 * Usage: node scripts/run-ratchets.mjs [--factory]
 *   Always: scripts/check-*.mjs, the workflow lint, the ratchet tests
 *   (scripts/tests/check-*.test.mjs) and the hook tests (.cursor/hooks/tests).
 *   --factory  also every other scripts/tests/*.test.mjs.
 * Runs everything before it fails, so one run names every red check.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const list = (root, dir, pattern) =>
  readdirSync(join(root, dir))
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => `${dir}/${name}`);

/**
 * @param {string} root
 * @returns {{ checks: string[], ratchetTests: string[], factoryTests: string[] }}
 */
export function discover(root) {
  const tests = list(root, "scripts/tests", /\.test\.mjs$/);
  const isRatchetTest = (file) => file.startsWith("scripts/tests/check-");
  return {
    checks: list(root, "scripts", /^check-.*\.mjs$/),
    ratchetTests: [
      ...tests.filter(isRatchetTest),
      ...list(root, ".cursor/hooks/tests", /\.test\.mjs$/),
    ],
    factoryTests: tests.filter((file) => !isRatchetTest(file)),
  };
}

function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const { checks, ratchetTests, factoryTests } = discover(root);
  const commands = [
    ...checks.map((file) => ["node", [file]]),
    ["bash", ["scripts/lint-workflows.sh"]],
    ["node", ["--test", ...ratchetTests, ...(argv.includes("--factory") ? factoryTests : [])]],
  ];
  const failed = [];
  for (const [command, args] of commands) {
    const label = args[0] === "--test" ? "node --test" : args[0];
    console.log(`\n== ${label}`);
    const { status } = spawnSync(command, args, { cwd: root, stdio: "inherit" });
    if (status !== 0) {
      failed.push(label);
    }
  }
  if (failed.length > 0) {
    console.error(`\nRatchets failed: ${failed.join(", ")}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}

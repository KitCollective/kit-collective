#!/usr/bin/env node
/**
 * Shows whether a test guards its change. In a copy outside the checkout it runs the test, breaks
 * the change there (reverts files to the base, or applies one edit that inverts a condition), and
 * runs the test again. The checkout is only read, never written; the copy is removed at the end,
 * and its path is printed first so a hard stop still leaves it findable.
 *
 * Usage:
 *   node scripts/break-it.mjs --run "<test command>" [--base <ref>] --revert <path> [--revert <path>]...
 *   node scripts/break-it.mjs --run "<test command>" --edit <path> --find <text> --replace <text>
 *
 * The copy holds the working tree as it is, uncommitted and untracked files included, and links
 * to the checkout's ignored `node_modules` folders so the test can load its dependencies.
 *
 * Exit: 0 guarded (green before, red after), 1 hollow (green after), 2 usage, 3 not verified.
 */
import { execFileSync, spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

const EXIT = { guarded: 0, hollow: 1, usage: 2, notVerified: 3 };
const USAGE =
  'usage: node scripts/break-it.mjs --run "<test command>" [--base <ref>] (--revert <path>... | --edit <path> --find <text> --replace <text>)';

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const gitPaths = (cwd, ...args) =>
  git(cwd, ...args, "-z")
    .split("\0")
    .filter(Boolean);

let options;
try {
  ({ values: options } = parseArgs({
    options: {
      run: { type: "string" },
      base: { type: "string", default: "origin/development" },
      revert: { type: "string", multiple: true, default: [] },
      edit: { type: "string" },
      find: { type: "string" },
      replace: { type: "string" },
    },
  }));
} catch (error) {
  console.error(`${error.message}\n${USAGE}`);
  process.exit(EXIT.usage);
}
const hasEdit = options.edit !== undefined;
if (
  !options.run ||
  (options.revert.length === 0) === !hasEdit ||
  (hasEdit && (options.find === undefined || options.replace === undefined))
) {
  console.error(USAGE);
  process.exit(EXIT.usage);
}

const copy = mkdtempSync(join(tmpdir(), "break-it-"));
console.log(`copy: ${copy}`);
let running;

/** `rmSync` removes a `node_modules` link itself and never follows it into the checkout. */
function removeCopy() {
  try {
    rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
  if (existsSync(copy)) console.log(`copy kept: ${copy}`);
}

function stopRunning() {
  if (!running || running.exitCode !== null) return;
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/PID", String(running.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      process.kill(-running.pid, "SIGKILL");
    }
  } catch {}
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stopRunning();
    console.log("result: stopped");
    removeCopy();
    process.exit(130);
  });
}

/** The checkout's working tree in a clone that shares its objects; nothing is written to the checkout. */
function prepare(top) {
  const head = git(top, "rev-parse", "HEAD").trim();
  git(top, "clone", "-q", "--shared", "--no-checkout", top, copy);
  git(copy, "checkout", "-q", "--detach", head);
  const changed = [
    ...gitPaths(top, "diff", "--name-only", "--no-renames", "HEAD"),
    ...gitPaths(top, "ls-files", "-o", "--exclude-standard"),
  ];
  for (const path of changed) {
    const target = join(copy, path);
    if (existsSync(join(top, path))) {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(top, path), target);
    } else {
      rmSync(target, { force: true });
    }
  }
  const installed = gitPaths(top, "ls-files", "-o", "-i", "--exclude-standard", "--directory")
    .map((path) => path.replace(/\/$/, ""))
    .filter((path) => basename(path) === "node_modules");
  for (const path of installed) {
    mkdirSync(dirname(join(copy, path)), { recursive: true });
    symlinkSync(join(top, path), join(copy, path), "junction");
  }
}

const read = (path) => (existsSync(path) ? readFileSync(path) : undefined);

function applyBreak(top) {
  const inRepo = (path) => relative(top, resolve(path)).split("\\").join("/");
  if (hasEdit) {
    const file = join(copy, inRepo(options.edit));
    const text = read(file)?.toString("utf8");
    const count = text === undefined ? 0 : text.split(options.find).length - 1;
    if (count !== 1) {
      throw new Error(`the edit's find text occurs ${count} times in ${options.edit}, needs once`);
    }
    writeFileSync(
      file,
      text.replace(options.find, () => options.replace),
    );
    return;
  }
  let base;
  try {
    base = git(top, "rev-parse", "--verify", "-q", `${options.base}^{commit}`).trim();
  } catch {
    throw new Error(`base ${options.base} is not a commit`);
  }
  for (const given of options.revert) {
    const path = inRepo(given);
    const file = join(copy, path);
    const before = read(file);
    let inBase = true;
    try {
      git(copy, "cat-file", "-e", `${base}:${path}`);
    } catch {
      inBase = false;
    }
    if (inBase) git(copy, "checkout", "-q", base, "--", path);
    else rmSync(file, { force: true });
    const after = read(file);
    if (before === after || (before && after && before.equals(after))) {
      throw new Error(`reverting ${given} to ${options.base} changes nothing`);
    }
  }
}

function runTest() {
  return new Promise((done) => {
    let output = "";
    running = spawn(options.run, {
      cwd: copy,
      shell: true,
      // Set when this script runs under `node --test`; an inner `node --test` would then skip its files.
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    running.stdout.on("data", (chunk) => {
      output += chunk;
      process.stdout.write(chunk);
    });
    running.stderr.on("data", (chunk) => {
      output += chunk;
      process.stderr.write(chunk);
    });
    running.on("error", (error) => done({ green: false, output: `${output}${error.message}` }));
    running.on("close", (code) => done({ green: code === 0, output }));
  });
}

/** The first assertion line, and the first place in the copy (outside dependencies) it points at. */
function failingLine(output) {
  const lines = output.split(/\r?\n/);
  const failing = lines.find((line) => /AssertionError|not ok|✖|FAIL|Error:|Expected/.test(line));
  if (failing) console.log(`failing: ${failing.trim()}`);
  const slashed = output.replace(/\\+/g, "/");
  for (const root of new Set([copy, realpathSync.native(copy)])) {
    const prefix = root.replace(/\\+/g, "/").replace(/[.*+?^${}()|[\]]/g, "\\$&");
    const places = slashed.matchAll(new RegExp(`${prefix}/([^\\s:()'"]+):(\\d+)`, "gi"));
    for (const [, file, line] of places) {
      if (!file.split("/").includes("node_modules")) {
        console.log(`at: ${file}:${line}`);
        return;
      }
    }
  }
}

let exitCode;
try {
  let top;
  try {
    top = git(process.cwd(), "rev-parse", "--show-toplevel").trim();
    prepare(top);
  } catch (error) {
    throw new Error(`the copy could not be prepared: ${error.message.split("\n")[0]}`);
  }
  const before = await runTest();
  console.log(`before: ${before.green ? "green" : "red"}`);
  if (!before.green) throw new Error("the test fails before anything is broken");
  applyBreak(top);
  const after = await runTest();
  console.log(`after: ${after.green ? "green" : "red"}`);
  if (after.green) {
    console.log("result: hollow");
    exitCode = EXIT.hollow;
  } else {
    failingLine(after.output);
    console.log("result: guarded");
    exitCode = EXIT.guarded;
  }
} catch (error) {
  console.log(`result: not verified (${error.message})`);
  exitCode = EXIT.notVerified;
} finally {
  removeCopy();
}
process.exit(exitCode);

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
 * the entries of the checkout's ignored `node_modules` folders so the test can load its
 * dependencies; a workspace package links to its folder in the copy. Other ignored files (a
 * package's built `dist`) are not copied: a test that loads them builds them in its command.
 *
 * Stop it with Ctrl+C. On Windows a hard kill of this script (Task Manager, `taskkill /F` without
 * `/T`) leaves the test command running in the copy; stop the tree by the script's process id
 * with `taskkill /PID <pid> /T /F`.
 *
 * One run per checkout: the first line names the run's process id, start time and lock file (in
 * the temp folder, named from a hash of the checkout path). While that process lives and the lock is
 * under two hours old, a second run in the same checkout refuses with exit 3 and runs nothing; wait
 * for the first in the foreground. A lock whose process is gone, or that is older, is replaced. The
 * lock is created with its content in one step; one that cannot be read counts as held for a few
 * seconds.
 *
 * Exit: 0 guarded (green before, red after), 1 hollow (green after), 2 usage, 3 not verified.
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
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

const LOCK_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const UNREADABLE_LOCK_GRACE_MS = 10 * 1000;
const clock = (date) => date.toTimeString().slice(0, 5);
const started = new Date();

let top;
try {
  top = realpathSync.native(git(process.cwd(), "rev-parse", "--show-toplevel").trim());
} catch (error) {
  console.log(`result: not verified (no git checkout here: ${error.message.split("\n")[0]})`);
  process.exit(EXIT.notVerified);
}
const lock = join(
  tmpdir(),
  `break-it-${createHash("sha256").update(top).digest("hex").slice(0, 16)}.lock`,
);
console.log(`break-it: pid ${process.pid}, started ${clock(started)}, lock ${lock}`);

const readText = (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined);

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/**
 * Takes the checkout's lock. The content is written in full to a file of this run's own, then
 * hard-linked into place: the link fails when a lock exists, so of two runs started at once one
 * wins, and the lock is never seen empty or half written. Returns the live holder when another
 * run has it; a lock that cannot be read is held while it is younger than a few seconds. A stale
 * lock is removed only while it still holds what was read.
 */
function takeLock() {
  const mine = JSON.stringify({ pid: process.pid, started: started.toISOString() });
  const draft = `${lock}.${process.pid}.tmp`;
  writeFileSync(draft, mine);
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        linkSync(draft, lock);
        process.on("exit", () => removeLockIf(mine));
        return undefined;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
      const text = readText(lock);
      let holder;
      try {
        holder = JSON.parse(text);
      } catch {
        const changed = existsSync(lock) ? statSync(lock).mtimeMs : 0;
        if (Date.now() - changed < UNREADABLE_LOCK_GRACE_MS) {
          return { pid: "unknown", started: new Date(changed) };
        }
      }
      const since = Date.parse(holder?.started);
      if (
        Number.isInteger(holder?.pid) &&
        alive(holder.pid) &&
        Date.now() - since < LOCK_MAX_AGE_MS
      ) {
        return { pid: holder.pid, started: new Date(since) };
      }
      removeLockIf(text);
    }
  } finally {
    rmSync(draft, { force: true });
  }
  throw new Error("it kept changing");
}

/** Removes the lock only while it holds `text`: a lock another run has taken since is kept. */
function removeLockIf(text) {
  try {
    if (readText(lock) === text) rmSync(lock, { force: true });
  } catch {}
}

try {
  const holder = takeLock();
  if (holder) {
    console.log(
      `result: not verified (another break-it holds this checkout: pid ${holder.pid}, started ${clock(holder.started)}; wait for it in the foreground)`,
    );
    process.exit(EXIT.notVerified);
  }
} catch (error) {
  console.log(`result: not verified (the lock ${lock} could not be taken: ${error.message})`);
  process.exit(EXIT.notVerified);
}

// Real paths throughout: on macOS the temp folder is a link (`/var` to `/private/var`), and git and
// node report the resolved path.
const copy = realpathSync.native(mkdtempSync(join(tmpdir(), "break-it-")));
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
  for (const path of installed) linkInstalled(top, path);
}

/**
 * Links each entry of an installed `node_modules` folder (and of its `@scope` folders) into the copy.
 * An entry that resolves to the checkout's own sources, such as a workspace package, links to the
 * same folder in the copy, so the test loads and writes the copy's code, not the checkout's.
 */
function linkInstalled(top, path) {
  mkdirSync(join(copy, path), { recursive: true });
  for (const entry of readdirSync(join(top, path), { withFileTypes: true })) {
    const name = join(path, entry.name);
    if (entry.name.startsWith("@") && entry.isDirectory()) {
      linkInstalled(top, name);
      continue;
    }
    let real;
    try {
      real = realpathSync.native(join(top, name));
    } catch {
      continue;
    }
    if (!statSync(real).isDirectory()) {
      copyFileSync(real, join(copy, name));
      continue;
    }
    const inside = relative(top, real);
    const source =
      !inside.startsWith("..") &&
      !isAbsolute(inside) &&
      !/(^|[\\/])node_modules([\\/]|$)/.test(inside);
    symlinkSync(source ? join(copy, inside) : real, join(copy, name), "junction");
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
  const prefix = copy.replace(/\\+/g, "/").replace(/[.*+?^${}()|[\]]/g, "\\$&");
  const places = slashed.matchAll(new RegExp(`${prefix}/([^\\s:()'"]+):(\\d+)`, "gi"));
  for (const [, file, line] of places) {
    if (!file.split("/").includes("node_modules")) {
      console.log(`at: ${file}:${line}`);
      return;
    }
  }
}

let exitCode;
try {
  try {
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

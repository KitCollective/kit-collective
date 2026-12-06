import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "break-it.mjs");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

const made = [];
const running = [];
after(() => {
  for (const child of running) stopTree(child);
  for (const path of made) rmSync(path, { recursive: true, force: true, maxRetries: 5 });
});

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** A repository whose base has a wrong `sum`; the uncommitted change fixes it and adds tests. */
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "break-it-lock-repo-"));
  made.push(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "test");
  git(root, "config", "core.autocrlf", "false");
  write(root, "sum.mjs", "export const sum = (a, b) => a - b;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  git(root, "tag", "base");
  write(root, "sum.mjs", "export const sum = (a, b) => a + b;\n");
  write(
    root,
    "sum.test.mjs",
    'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { sum } from "./sum.mjs";\ntest("sum adds", () => assert.equal(sum(2, 3), 5));\n',
  );
  write(root, "slow.test.mjs", 'console.log("RUNNING");\nsetTimeout(() => {}, 60000);\n');
  return root;
}

const GUARDED = ["--base", "base", "--revert", "sum.mjs", "--run", "node --test sum.test.mjs"];
const SLOW = ["--base", "base", "--revert", "sum.mjs", "--run", "node slow.test.mjs"];

const breakIt = (root, args = GUARDED) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: "utf8" });

/** The lock file the run names on its first line. */
function lockOf(stdout) {
  const lock = stdout.match(/^break-it: pid \d+, started \d\d:\d\d, lock (.+)$/m)?.[1];
  assert.ok(lock, `no lock named:\n${stdout}`);
  return lock;
}

function stopTree(child) {
  if (child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else child.kill("SIGINT");
}

/** Starts a run whose test command waits a minute, and resolves once that command is running. */
function startSlow(root) {
  const child = spawn(process.execPath, [SCRIPT, ...SLOW], { cwd: root });
  running.push(child);
  let stdout = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  const started = new Promise((resolve, reject) => {
    child.stdout.on("data", () => stdout.includes("RUNNING") && resolve());
    exited.then(() => reject(new Error(`the slow run ended early:\n${stdout}`)));
  });
  return { child, started, exited, output: () => stdout };
}

const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

test("the first line names the run's process id, its start time and its lock", () => {
  const run = breakIt(fixture());
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const first = run.stdout.split(/\r?\n/)[0];
  assert.match(first, /^break-it: pid (\d+), started \d\d:\d\d, lock .+$/);
  assert.notEqual(Number(first.match(/pid (\d+)/)[1]), process.pid);
});

test("a second run in the same checkout refuses while the first lives, and runs nothing", async () => {
  const root = fixture();
  const first = startSlow(root);
  await first.started;
  const firstPid = first.output().match(/^break-it: pid (\d+), started (\d\d:\d\d)/m);
  assert.ok(firstPid, first.output());

  const second = breakIt(root);
  assert.equal(second.status, 3, second.stdout + second.stderr);
  assert.match(
    second.stdout,
    new RegExp(
      `^result: not verified \\(another break-it holds this checkout: pid ${firstPid[1]}, started ${firstPid[2]}; wait for it in the foreground\\)$`,
      "m",
    ),
  );
  assert.doesNotMatch(second.stdout, /^copy: /m, "the refused run made a copy");
  assert.doesNotMatch(second.stdout, /^before: /m, "the refused run ran the test");
  assert.ok(existsSync(lockOf(first.output())), "the refusal removed the holder's lock");

  stopTree(first.child);
  await first.exited;
});

test("a run in another checkout is not refused by this checkout's lock", async () => {
  const first = startSlow(fixture());
  await first.started;
  const other = breakIt(fixture());
  assert.equal(other.status, 0, other.stdout + other.stderr);
  stopTree(first.child);
  await first.exited;
});

test("a lock whose process is gone, or that is over two hours old, is replaced", () => {
  const root = fixture();
  const lock = lockOf(breakIt(root).stdout);
  const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  for (const holder of [
    { pid: deadPid(), started: new Date().toISOString() },
    { pid: process.pid, started: threeHoursAgo },
  ]) {
    writeFileSync(lock, JSON.stringify(holder));
    const run = breakIt(root);
    assert.equal(run.status, 0, `${JSON.stringify(holder)}\n${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /^result: guarded$/m);
    assert.equal(existsSync(lock), false, "the replaced lock was left behind");
  }
});

test("the lock is released after a finished run and after a stopped one", async () => {
  const root = fixture();
  for (const args of [
    GUARDED,
    ["--base", "no-such-ref", "--revert", "sum.mjs", ...GUARDED.slice(4)],
  ]) {
    const run = breakIt(root, args);
    assert.equal(existsSync(lockOf(run.stdout)), false, `lock left after:\n${run.stdout}`);
  }

  const slow = startSlow(root);
  await slow.started;
  const lock = lockOf(slow.output());
  assert.ok(existsSync(lock), "no lock while running");
  stopTree(slow.child);
  await slow.exited;
  // On Windows the stop is a hard kill that leaves the file; its process is gone, so it is stale.
  if (process.platform !== "win32") assert.equal(existsSync(lock), false, "lock left after Ctrl+C");
  const next = breakIt(root);
  assert.equal(next.status, 0, next.stdout + next.stderr);
});

test("an exiting run leaves a lock that is no longer its own", () => {
  const root = fixture();
  const lock = lockOf(breakIt(root).stdout);
  const other = JSON.stringify({ pid: process.pid, started: new Date().toISOString() });
  write(
    root,
    "take.mjs",
    `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(lock)}, ${JSON.stringify(other)});\n`,
  );
  breakIt(root, ["--base", "base", "--revert", "sum.mjs", "--run", "node take.mjs"]);
  assert.equal(existsSync(lock), true, "the exiting run removed a lock it no longer held");
  assert.equal(readFileSync(lock, "utf8"), other);
  rmSync(lock);
});

test("an empty lock younger than a few seconds is held; an older one is replaced", () => {
  const root = fixture();
  const lock = lockOf(breakIt(root).stdout);
  writeFileSync(lock, "");
  const young = breakIt(root);
  assert.equal(young.status, 3, young.stdout + young.stderr);
  assert.match(young.stdout, /^result: not verified \(another break-it holds this checkout: /m);
  assert.doesNotMatch(young.stdout, /^copy: /m, "the refused run made a copy");
  assert.equal(existsSync(lock), true, "the refused run removed the empty lock");

  const minuteAgo = new Date(Date.now() - 60 * 1000);
  utimesSync(lock, minuteAgo, minuteAgo);
  const old = breakIt(root);
  assert.equal(old.status, 0, old.stdout + old.stderr);
  assert.match(old.stdout, /^result: guarded$/m);
  assert.equal(existsSync(lock), false, "the replaced lock was left behind");
});

test("of two runs started at once in one checkout, one proceeds and the other refuses", async () => {
  const root = fixture();
  const ran = join(root, "ran.log");
  write(
    root,
    "count.test.mjs",
    `import { appendFileSync } from "node:fs";\nimport assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { sum } from "./sum.mjs";\nappendFileSync(${JSON.stringify(ran)}, "ran\\n");\ntest("sum adds", () => assert.equal(sum(2, 3), 5));\n`,
  );
  const args = ["--base", "base", "--revert", "sum.mjs", "--run", "node --test count.test.mjs"];
  const start = () =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: root });
      running.push(child);
      let stdout = "";
      child.stdout.on("data", (chunk) => (stdout += chunk));
      child.on("exit", (status) => resolve({ status, stdout }));
    });
  const runs = await Promise.all([start(), start()]);
  const statuses = runs.map((run) => run.status).sort();
  assert.deepEqual(statuses, [0, 3], runs.map((run) => run.stdout).join("\n----\n"));
  const refused = runs.find((run) => run.status === 3);
  assert.match(
    refused.stdout,
    /^result: not verified \(another break-it holds this checkout: pid \d+, started \d\d:\d\d; wait for it in the foreground\)$/m,
  );
  assert.equal(readFileSync(ran, "utf8"), "ran\nran\n", "the test ran more than once per state");
});

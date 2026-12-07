import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "break-it.mjs");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

const made = [];
after(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true, maxRetries: 5 });
});

function temp(prefix) {
  const path = mkdtempSync(join(tmpdir(), prefix));
  made.push(path);
  return path;
}

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/**
 * A small copy of the fixture in `break-it.test.mjs`: the base has a wrong `sum`, the change fixes
 * it and adds its test, both committed and tagged `round1` as the head of a previous verdict.
 */
function fixture() {
  const root = temp("break-it-scope-repo-");
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "test");
  git(root, "config", "core.autocrlf", "false");
  write(root, ".gitignore", "node_modules/\n");
  write(root, "sum.mjs", "export const sum = (a, b) => a - b;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  git(root, "tag", "base");
  write(root, "sum.mjs", "export const sum = (a, b) => a + b;\n");
  write(
    root,
    "sum.test.mjs",
    [
      'import assert from "node:assert/strict";',
      'import { test } from "node:test";',
      'import { sum } from "./sum.mjs";',
      'test("sum adds", () => assert.equal(sum(2, 3), 5));',
      "",
    ].join("\n"),
  );
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "change");
  git(root, "tag", "round1");
  return root;
}

const BREAK_SUM = [
  "--base",
  "base",
  "--revert",
  "sum.mjs",
  "--test",
  "sum.test.mjs",
  "--run",
  "node --test --test-reporter=tap sum.test.mjs",
];

/** Runs the script with its own temp folder, so a copy it makes is seen there. */
function breakIt(root, args, env = {}) {
  const ownTemp = temp("break-it-scope-tmp-");
  const run = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      TMPDIR: ownTemp,
      TEMP: ownTemp,
      TMP: ownTemp,
      ...env,
    },
  });
  return { ...run, ownTemp, out: run.stdout + run.stderr };
}

/** The checkout lock the run names on its first line (harness-v2/53) is gone once it has ended. */
function assertLockReleased(run) {
  const lock = run.stdout.match(/^break-it: pid \d+, started \d\d:\d\d, lock (.+)$/m)?.[1];
  assert.ok(lock, `no lock named:\n${run.out}`);
  assert.equal(existsSync(lock), false, `the lock ${lock} was left behind`);
}

test("a break whose target and test are unchanged since the last round is skipped, exit 4, with no copy", () => {
  const root = fixture();
  const run = breakIt(root, ["--since", "round1", ...BREAK_SUM]);
  assert.equal(run.status, 4, run.out);
  assert.match(run.stdout, /^scope: skipped \(unchanged since round1\)$/m);
  assert.doesNotMatch(run.stdout, /^copy: /m);
  assert.doesNotMatch(run.stdout, /^before: /m);
  assert.deepEqual(readdirSync(run.ownTemp), [], "a skipped run made a copy");
  assertLockReleased(run);
});

test("a break whose target changed since the last round runs", () => {
  const root = fixture();
  const run = breakIt(root, ["--since", "base", ...BREAK_SUM]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.stdout, /^scope: run \(sum\.mjs changed since base\)$/m);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("a test file changed in the working tree since the last round makes the break run", () => {
  const root = fixture();
  write(root, "sum.test.mjs", `${readFileSync(join(root, "sum.test.mjs"), "utf8")}// more\n`);
  const run = breakIt(root, ["--since", "round1", ...BREAK_SUM]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.stdout, /^scope: run \(sum\.test\.mjs changed since round1\)$/m);
});

test("--always runs an unchanged break, for one that targets an open finding", () => {
  const root = fixture();
  const run = breakIt(root, ["--since", "round1", "--always", ...BREAK_SUM]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.stdout, /^scope: run \(--always\)$/m);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("more than 15 files changed since the last round makes the round a full one", () => {
  const root = fixture();
  for (let index = 1; index <= 16; index += 1) write(root, `notes/${index}.md`, "x\n");
  const run = breakIt(root, ["--since", "round1", ...BREAK_SUM]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.stdout, /^scope: full \(16 files changed since round1, more than 15\)$/m);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("15 unrelated files changed is still a scoped round", () => {
  const root = fixture();
  for (let index = 1; index <= 15; index += 1) write(root, `notes/${index}.md`, "x\n");
  const run = breakIt(root, ["--since", "round1", ...BREAK_SUM]);
  assert.equal(run.status, 4, run.out);
});

test("a change to test infrastructure since the last round makes the round a full one", () => {
  for (const path of [
    "package.json",
    "pnpm-lock.yaml",
    "apps/api/vitest.config.ts",
    ".github/workflows/ci.yml",
    ".claude/settings.json",
    "scripts/break-it.mjs",
  ]) {
    const root = fixture();
    write(root, path, "{}\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "infra");
    const run = breakIt(root, ["--since", "round1", ...BREAK_SUM]);
    assert.equal(run.status, 0, `${path}\n${run.out}`);
    assert.match(
      run.stdout,
      new RegExp(
        `^scope: full \\(test infrastructure changed: ${path.replace(/\./g, "\\.")}\\)$`,
        "m",
      ),
    );
  }
});

test("a --since that is not a commit is not verified, never a skip", () => {
  const root = fixture();
  const run = breakIt(root, ["--since", "no-such-ref", ...BREAK_SUM]);
  assert.equal(run.status, 3, run.out);
  assert.match(run.stdout, /^result: not verified \(since no-such-ref is not a commit\)$/m);
});

test("the usage names exit 4 as a skip", () => {
  const run = breakIt(fixture(), []);
  assert.equal(run.status, 2, run.out);
  assert.match(run.stderr, /4 skipped: nothing changed since the last round/);
  assert.match(run.stderr, /--since <sha>/);
  assert.match(run.stderr, /--timeout <seconds>/);
});

test("a --timeout beyond the 32-bit timer range is a usage error, not a 1 ms timer", () => {
  const run = breakIt(fixture(), [...BREAK_SUM, "--timeout", "2147484"]);
  assert.equal(run.status, 2, run.out);
  assert.match(run.stderr, /--timeout must be at most 2147483 seconds/);
  assert.doesNotMatch(run.stdout, /^before: /m);
});

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test("a test run past --timeout is stopped with its process tree and is not verified", async () => {
  const root = fixture();
  write(
    root,
    "slow.mjs",
    [
      'import { spawn } from "node:child_process";',
      'import { writeFileSync } from "node:fs";',
      'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });',
      "writeFileSync(process.env.PID_FILE, String(child.pid));",
      "setTimeout(() => {}, 60000);",
      "",
    ].join("\n"),
  );
  const pidFile = join(temp("break-it-scope-pid-"), "pid");
  const started = Date.now();
  const run = breakIt(
    root,
    ["--base", "base", "--revert", "sum.mjs", "--timeout", "2", "--run", "node slow.mjs"],
    { PID_FILE: pidFile },
  );
  assert.equal(run.status, 3, run.out);
  assert.match(run.stdout, /^result: not verified \(timed out\)$/m);
  assert.ok(Date.now() - started < 30000, "the timeout did not stop the run");
  const grandchild = Number(readFileSync(pidFile, "utf8"));
  for (let wait = 0; wait < 20 && alive(grandchild); wait += 1) {
    await new Promise((done) => setTimeout(done, 100));
  }
  assert.equal(alive(grandchild), false, `the test's own child ${grandchild} still runs`);
  assert.deepEqual(readdirSync(run.ownTemp), [], "the copy was left behind");
  assertLockReleased(run);
});

test("--log appends one JSON line per invocation", () => {
  const root = fixture();
  const log = join(temp("break-it-scope-log-"), "breaks.jsonl");
  const skipped = breakIt(root, ["--since", "round1", "--log", log, ...BREAK_SUM]);
  assert.equal(skipped.status, 4, skipped.out);
  const ran = breakIt(root, ["--since", "base", "--log", log, ...BREAK_SUM]);
  assert.equal(ran.status, 0, ran.out);
  write(root, "package.json", "{}\n");
  const full = breakIt(root, ["--since", "round1", "--log", log, ...BREAK_SUM]);
  assert.equal(full.status, 0, full.out);
  const lines = readFileSync(log, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
  const head = git(root, "rev-parse", "HEAD").trim();
  assert.deepEqual(
    lines.map(({ scope, result }) => ({ scope, result })),
    [
      { scope: "skipped", result: "skipped" },
      { scope: "run", result: "guarded" },
      { scope: "full", result: "guarded" },
    ],
  );
  for (const line of lines) {
    assert.equal(line.head, head);
    assert.deepEqual(line.targets, ["sum.mjs"]);
    assert.deepEqual(line.tests, ["sum.test.mjs"]);
    assert.equal(line.command, "node --test --test-reporter=tap sum.test.mjs");
    assert.ok(!Number.isNaN(Date.parse(line.time)), line.time);
    assert.equal(typeof line.seconds, "number");
  }
});

test("review says when a later round scopes its breaks, and the Reviewer rule names the script", () => {
  const review = readFileSync(join(ROOT, ".agents/skills/review/SKILL.md"), "utf8");
  const step5 = review.match(/^5\. \*\*Test the tests\.\*\*.*$/m)?.[0] ?? "";
  for (const text of [
    "--since",
    "--test",
    "--log",
    "--always",
    "15 minutes",
    "in the foreground",
  ]) {
    assert.ok(step5.includes(text), `step 5 lacks ${text}`);
  }
  assert.match(review, /^\d+\. Breaks: .*skipped.*scope: full/m);
  const reviewer = readFileSync(join(ROOT, ".agents/specialists/reviewer.md"), "utf8");
  const rows = [...reviewer.matchAll(/^\| (From round 2, [^|]*)\| ([^|]*)\|$/gm)];
  assert.equal(rows.length, 1, "the Reviewer rules need one row that starts From round 2");
  const [, rule, enforcedBy] = rows[0];
  for (const text of ["`--since`", "`--test`", "`--always`"]) {
    assert.ok(rule.includes(text), `the round scope rule lacks ${text}`);
  }
  assert.equal(enforcedBy.trim(), "`scripts/break-it.mjs`");
});

import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "break-it.mjs");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

const made = [];
after(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true, maxRetries: 5 });
});

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/**
 * A repository whose base has a wrong `sum`; the change (left uncommitted, as in a build before
 * its commit, unless `commit`) fixes it and adds tests. `sum.test.mjs` imports an ignored
 * `node_modules` package, so the copy must reach the checkout's installed dependencies.
 */
function fixture({ commit = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), "break-it-repo-"));
  made.push(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "user.name", "test");
  git(root, "config", "core.autocrlf", "false");
  write(root, ".gitignore", "node_modules/\n");
  write(root, "sum.mjs", "export const sum = (a, b) => a - b;\n");
  write(root, "keep.mjs", "export const keep = 1;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  git(root, "tag", "base");
  write(
    root,
    "node_modules/dep/package.json",
    '{ "name": "dep", "type": "module", "main": "index.mjs" }\n',
  );
  write(root, "node_modules/dep/index.mjs", "export const five = 5;\n");
  write(root, "sum.mjs", "export const sum = (a, b) => a + b;\n");
  write(
    root,
    "sum.test.mjs",
    [
      'import assert from "node:assert/strict";',
      'import { test } from "node:test";',
      'import { five } from "dep";',
      'import { sum } from "./sum.mjs";',
      'test("sum adds", () => {',
      "  assert.equal(sum(2, 3), five);",
      "});",
      "",
    ].join("\n"),
  );
  write(
    root,
    "hollow.test.mjs",
    'import assert from "node:assert/strict";\nimport { test } from "node:test";\ntest("hollow", () => assert.equal(1, 1));\n',
  );
  write(
    root,
    "broken.test.mjs",
    'import assert from "node:assert/strict";\nimport { test } from "node:test";\ntest("broken", () => assert.equal(1, 2));\n',
  );
  if (commit) {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "change");
  }
  return root;
}

/** Every byte under the checkout (outside `.git`) and git's view of it. */
function snapshot(root) {
  const files = {};
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.name === ".git") continue;
      if (entry.isSymbolicLink()) files[relative(root, path)] = `link ${readlinkSync(path)}`;
      else if (entry.isDirectory()) walk(path);
      else
        files[relative(root, path)] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk(root);
  return {
    files,
    status: git(root, "status", "--porcelain", "--ignored", "--untracked-files=all"),
    refs: git(root, "for-each-ref"),
    head: git(root, "rev-parse", "HEAD"),
    worktrees: git(root, "worktree", "list", "--porcelain"),
    stash: git(root, "stash", "list"),
  };
}

function breakIt(root, args) {
  const before = snapshot(root);
  const run = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: "utf8" });
  assert.deepEqual(snapshot(root), before, "the checkout changed");
  const copy = run.stdout.match(/^copy: (.+)$/m)?.[1];
  assert.ok(copy, `no copy path printed:\n${run.stdout}${run.stderr}`);
  assert.equal(existsSync(copy), false, `copy left behind at ${copy}`);
  return run;
}

// The reporter is named: Node 23 and later default to `spec` even when piped, older Node to TAP.
const RUN_SUM = ["--run", "node --test --test-reporter=tap sum.test.mjs"];

test("a test that guards its change is green before, red after the revert, with its failing line", () => {
  const root = fixture();
  const run = breakIt(root, ["--base", "base", "--revert", "sum.mjs", ...RUN_SUM]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^before: green$/m);
  assert.match(run.stdout, /^after: red$/m);
  assert.match(run.stdout, /^failing: not ok \d+ - sum adds$/m);
  assert.match(run.stdout, /^at: sum\.test\.mjs:\d+/m);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("with the spec reporter the failing line names the failing test and its place", () => {
  const root = fixture();
  const run = breakIt(root, [
    "--base",
    "base",
    "--revert",
    "sum.mjs",
    "--run",
    "node --test --test-reporter=spec sum.test.mjs",
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^failing: ✖ sum adds( \(|$)/m);
  assert.match(run.stdout, /^at: sum\.test\.mjs:\d+/m);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("a test that stays green when the change is undone is hollow, exit 1", () => {
  const root = fixture();
  const run = breakIt(root, [
    "--base",
    "base",
    "--revert",
    "sum.mjs",
    "--run",
    "node --test --test-reporter=tap hollow.test.mjs",
  ]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^after: green$/m);
  assert.match(run.stdout, /^result: hollow$/m);
});

test("a test that fails before anything is broken is not verified, exit 3", () => {
  const root = fixture();
  const run = breakIt(root, [
    "--base",
    "base",
    "--revert",
    "sum.mjs",
    "--run",
    "node --test --test-reporter=tap broken.test.mjs",
  ]);
  assert.equal(run.status, 3, run.stdout + run.stderr);
  assert.match(run.stdout, /^before: red$/m);
  assert.match(run.stdout, /^result: not verified/m);
});

test("a copy that cannot be prepared is not verified, never a pass", () => {
  const root = fixture();
  for (const args of [
    ["--base", "base", "--revert", "missing.mjs"],
    ["--base", "base", "--revert", "keep.mjs"],
    ["--base", "no-such-ref", "--revert", "sum.mjs"],
    ["--edit", "sum.mjs", "--find", "a * b", "--replace", "a"],
    ["--edit", "sum.mjs", "--find", "a", "--replace", "b"],
  ]) {
    const run = breakIt(root, [...args, ...RUN_SUM]);
    assert.equal(run.status, 3, `${args.join(" ")}\n${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /^result: not verified/m);
  }
});

test("a condition can be inverted by giving the edit, without reverting the change", () => {
  const root = fixture({ commit: true });
  const guarded = breakIt(root, [
    "--edit",
    "sum.mjs",
    "--find",
    "a + b",
    "--replace",
    "a * b",
    ...RUN_SUM,
  ]);
  assert.equal(guarded.status, 0, guarded.stdout + guarded.stderr);
  assert.match(guarded.stdout, /^result: guarded$/m);
  const hollow = breakIt(root, [
    "--edit",
    "sum.mjs",
    "--find",
    "a + b",
    "--replace",
    "b + a",
    ...RUN_SUM,
  ]);
  assert.equal(hollow.status, 1, hollow.stdout + hollow.stderr);
});

test("the ignored dependencies the copy reached are still in the checkout", () => {
  const root = fixture();
  breakIt(root, ["--base", "base", "--revert", "sum.mjs", ...RUN_SUM]);
  assert.equal(
    readFileSync(join(root, "node_modules/dep/index.mjs"), "utf8"),
    "export const five = 5;\n",
  );
});

test("a workspace package linked in node_modules is the copy's, not the checkout's", () => {
  const root = fixture();
  write(
    root,
    "packages/lib/package.json",
    '{ "name": "lib", "type": "module", "main": "index.mjs" }\n',
  );
  write(root, "packages/lib/index.mjs", "export const val = 1;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "lib");
  git(root, "tag", "lib-base");
  write(root, "packages/lib/index.mjs", "export const val = 2;\n");
  mkdirSync(join(root, "apps/app/node_modules"), { recursive: true });
  symlinkSync(join(root, "packages/lib"), join(root, "apps/app/node_modules/lib"), "junction");
  write(
    root,
    "apps/app/lib.test.mjs",
    [
      'import assert from "node:assert/strict";',
      'import { writeFileSync } from "node:fs";',
      'import { test } from "node:test";',
      'import { val } from "lib";',
      'writeFileSync(new URL("generated.txt", import.meta.resolve("lib")), "x");',
      'test("lib has val 2", () => assert.equal(val, 2));',
      "",
    ].join("\n"),
  );
  const run = breakIt(root, [
    "--base",
    "lib-base",
    "--revert",
    "packages/lib/index.mjs",
    "--run",
    "node --test --test-reporter=tap apps/app/lib.test.mjs",
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("a file the change deletes is deleted in the copy too", () => {
  const root = fixture();
  rmSync(join(root, "keep.mjs"));
  write(
    root,
    "gone.test.mjs",
    'import assert from "node:assert/strict";\nimport { existsSync } from "node:fs";\nimport { test } from "node:test";\ntest("keep is gone", () => assert.equal(existsSync("keep.mjs"), false));\n',
  );
  const run = breakIt(root, [
    "--base",
    "base",
    "--revert",
    "keep.mjs",
    "--run",
    "node --test --test-reporter=tap gone.test.mjs",
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^result: guarded$/m);
});

test("stopped halfway, the checkout is unchanged and the copy is removed or its path printed", async () => {
  const root = fixture();
  write(root, "slow.test.mjs", 'console.log("RUNNING");\nsetTimeout(() => {}, 20000);\n');
  const before = snapshot(root);
  const child = spawn(
    process.execPath,
    [SCRIPT, "--base", "base", "--revert", "sum.mjs", "--run", "node slow.test.mjs"],
    {
      cwd: root,
    },
  );
  let stdout = "";
  let stopped = false;
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    if (stopped || !stdout.includes("RUNNING")) return;
    stopped = true;
    // On Windows a signal ends only the script; its test command is stopped by the tree of its id.
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else child.kill("SIGINT");
  });
  const status = await new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  assert.ok(stdout.includes("RUNNING"), stdout);
  assert.notEqual(status, 0);
  assert.deepEqual(snapshot(root), before, "the checkout changed");
  const copy = stdout.match(/^copy: (.+)$/m)?.[1];
  assert.ok(copy, stdout);
  made.push(copy);
  if (process.platform !== "win32") {
    assert.equal(existsSync(copy), false, `copy left behind at ${copy}`);
  }
});

test("build and review name the script for the see-it-red step", () => {
  const build = readFileSync(join(ROOT, ".agents/skills/build/SKILL.md"), "utf8");
  const review = readFileSync(join(ROOT, ".agents/skills/review/SKILL.md"), "utf8");
  assert.match(
    build.match(/^5\. \*\*Break it\.\*\*.*$/m)?.[0] ?? "",
    /node scripts\/break-it\.mjs/,
  );
  assert.match(
    review.match(/^5\. \*\*Test the tests\.\*\*.*$/m)?.[0] ?? "",
    /node scripts\/break-it\.mjs/,
  );
});

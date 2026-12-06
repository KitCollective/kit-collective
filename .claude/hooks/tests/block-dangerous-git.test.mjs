import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../shell-command.mjs";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "..", "block-dangerous-git.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";

const bash = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "",
});

function runHook(command) {
  const result = spawnSync(bash, [HOOK], { input: JSON.stringify({ command }), encoding: "utf8" });
  let body;
  try {
    body = JSON.parse(result.stdout.trim().split("\n").pop() || "{}");
  } catch {
    body = { permission: "invalid", stdout: result.stdout };
  }
  return { status: result.status, permission: body.permission };
}

const allowed = (command) => {
  const result = runHook(command);
  assert.equal(result.permission, "allow", `expected allow: ${command}`);
  assert.equal(result.status, 0);
};
const denied = (command) => {
  const result = runHook(command);
  assert.equal(result.permission, "deny", `expected deny: ${command}`);
  assert.equal(result.status, 2);
};

test("allows the leased rebase push of a claude/ branch, with its exact sha", () => {
  allowed(
    `git push --force-with-lease=claude/waitlist-consent-02-confirm:${SHA} origin HEAD:claude/waitlist-consent-02-confirm`,
  );
  allowed(`git push --force-with-lease=claude/a/b.c_d:${SHA} origin HEAD:claude/a/b.c_d`);
});

test("still allows a plain push and the other safe git commands", () => {
  allowed("git push origin HEAD:claude/x");
  allowed("git push -u origin claude/x");
  allowed("git status");
});

test("denies a bare force push in every spelling", () => {
  denied("git push --force origin claude/x");
  denied("git push -f origin claude/x");
  denied("git push origin claude/x --force");
  denied("git push --force-if-includes origin claude/x");
  denied("git push origin claude/x -f");
  denied("git push -fu origin claude/x");
});

test("denies a lease without a ref or without a full sha", () => {
  denied("git push --force-with-lease origin HEAD:claude/x");
  denied("git push --force-with-lease=claude/x origin HEAD:claude/x");
  denied(`git push --force-with-lease=claude/x:${SHA.slice(0, 39)} origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA}0 origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA.toUpperCase()} origin HEAD:claude/x`);
  denied("git push --force-with-lease=claude/x:HEAD origin HEAD:claude/x");
});

test("denies a +refspec, with or without a lease", () => {
  denied("git push origin +HEAD:claude/x");
  denied(`git push --force-with-lease=claude/x:${SHA} origin +HEAD:claude/x`);
});

test("denies a leased push to any branch that does not start with claude/", () => {
  for (const branch of [
    "main",
    "development",
    "release/1.0",
    "staging",
    "production",
    "engineer/x",
    "t3/x",
    "claude",
  ]) {
    denied(`git push --force-with-lease=${branch}:${SHA} origin HEAD:${branch}`);
  }
});

test("denies a lease and a refspec that name different branches", () => {
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/y`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:main`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:development`);
});

test("denies another remote, another source, or a path out of claude/", () => {
  denied(`git push --force-with-lease=claude/x:${SHA} upstream HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin main:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/../main`);
  denied(`git push --force-with-lease=claude/../main:${SHA} origin HEAD:claude/../main`);
});

test("denies anything added around the one allowed command", () => {
  const push = `git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x`;
  denied(`${push} && git push --force origin main`);
  denied(`${push}; git reset --hard`);
  denied(`${push} | cat`);
  denied(`${push} --force`);
  denied(`${push} main`);
  denied(`${push}\ngit push --force origin development`);
  denied(`echo ok && ${push}`);
  denied(`git -C ../other push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin "HEAD:claude/x"`);
  denied(`git push --force-with-lease=claude/x:${SHA} origin HEAD:claude/x $(rm -rf .)`);
});

test("keeps denying the other destructive commands", () => {
  denied("git reset --hard origin/development");
  denied("git clean -fd");
  denied("git branch -D claude/x");
  denied("git checkout .");
  denied("git restore .");
});

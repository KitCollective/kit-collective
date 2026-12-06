import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const HOOK = join(ROOT, ".claude", "hooks", "private-home.mjs");
const IDENTITY = {
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.invalid",
};

function git(cwd, ...args) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...IDENTITY },
  });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

function bareRepo() {
  const root = mkdtempSync(join(tmpdir(), "private-hook-"));
  const bare = join(root, "remote.git");
  git(root, "init", "-q", "--bare", "-b", "main", bare);
  const seed = join(root, "seed");
  git(root, "clone", "-q", bare, seed);
  writeFileSync(join(seed, "README.md"), "private\n");
  git(seed, "add", ".");
  git(seed, "commit", "-q", "-m", "seed");
  git(seed, "push", "-q", "origin", "HEAD:main");
  return { root, bare, seed };
}

function runHook(env) {
  const result = spawnSync(process.execPath, [HOOK], {
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
    env: { ...process.env, ...IDENTITY, CLAUDE_PROJECT_DIR: ROOT, ...env },
  });
  const message = JSON.parse(result.stdout);
  return { code: result.status, message };
}

test("the session start hook brings the folder up to date and says where it is", () => {
  const { root, bare, seed } = bareRepo();
  const dir = join(root, "home");
  git(root, "clone", "-q", bare, dir);
  writeFileSync(join(seed, "later.md"), "later\n");
  git(seed, "add", ".");
  git(seed, "commit", "-q", "-m", "later");
  git(seed, "push", "-q", "origin", "HEAD:main");
  const { code, message } = runHook({ KC_PRIVATE_REMOTE: bare, KC_PRIVATE_DIR: dir });
  assert.equal(code, 0);
  assert.equal(readFileSync(join(dir, "later.md"), "utf8").trim(), "later");
  assert.ok(message.systemMessage.includes(dir), message.systemMessage);
  assert.match(message.systemMessage, /up to date/);
  assert.equal(message.hookSpecificOutput.hookEventName, "SessionStart");
  assert.equal(message.hookSpecificOutput.additionalContext, message.systemMessage);
});

test("the hook clones a missing folder", () => {
  const { root, bare } = bareRepo();
  const dir = join(root, "home");
  const { code, message } = runHook({ KC_PRIVATE_REMOTE: bare, KC_PRIVATE_DIR: dir });
  assert.equal(code, 0);
  assert.equal(readFileSync(join(dir, "README.md"), "utf8").trim(), "private");
  assert.match(message.systemMessage, /up to date/);
});

test("when the folder cannot be brought up to date the hook says so and does not block", () => {
  const { root } = bareRepo();
  const dir = join(root, "home");
  const { code, message } = runHook({
    KC_PRIVATE_REMOTE: join(root, "missing.git"),
    KC_PRIVATE_DIR: dir,
  });
  assert.equal(code, 0);
  assert.match(message.systemMessage, /not up to date/);
  assert.ok(message.systemMessage.includes(dir), message.systemMessage);
  assert.match(message.systemMessage, /work that does not need it can go on/i);
  assert.equal(message.hookSpecificOutput.hookEventName, "SessionStart");
});

test("the settings run the hook at session start, after the link check", () => {
  const settings = JSON.parse(readFileSync(join(ROOT, ".claude", "settings.json"), "utf8"));
  const commands = settings.hooks.SessionStart.flatMap((entry) =>
    entry.hooks.map((hook) => hook.command),
  );
  assert.equal(commands.length, 2);
  assert.match(commands[0], /agent-links\.mjs/);
  assert.match(commands[1], /\.claude\/hooks\/private-home\.mjs/);
});

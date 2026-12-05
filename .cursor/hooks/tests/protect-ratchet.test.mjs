import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { normalizeShellCommand, resolveBash } from "../../../.claude/hooks/shell-command.mjs";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const HOOK = join(dirname(fileURLToPath(import.meta.url)), "..", "protect-ratchet.sh");
const BASH = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout.trim(),
});

function permission(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(BASH, [HOOK]);
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.on("error", reject);
    child.on("close", () => resolve(JSON.parse(stdout).permission));
    child.stdin.end(JSON.stringify({ tool_input: { command } }));
  });
}

const expect = (wanted, commands, read = (command) => command) => {
  for (const command of commands) {
    test(command, async () => assert.equal(await permission(read(command)), wanted));
  }
};

describe("Bash may not remove, move, empty or overwrite a guard", { concurrency: 8 }, () => {
  expect("deny", [
    "rm .claude/hooks/cursor-ratchet.mjs",
    "rm -rf .claude/hooks",
    "rmdir .claude/hooks",
    "rm .claude/settings.json",
    "rm .claude/settings.local.json",
    "rm -rf .claude",
    "rm -rf .cursor/",
    "rm -rf ./.claude/*",
    "rm -rf node_modules .claude",
    "rm .Claude/Settings.json",
    "rm '.cursor\\hooks.json'",
    "unlink .cursor/hooks.json",
    "mv .claude /tmp/old",
    "mv .cursor .cursor-old",
    "truncate -s 0 .claude/hooks/holdout-guard.mjs",
    "echo {} > .claude/settings.json",
    "echo x >> .claude/settings.json",
    ': > ".cursor/hooks.json"',
    "echo x > .cursor/hooks/protect-ratchet.sh",
    "cp /dev/null .claude/settings.json",
    "cp x.mjs .claude/hooks/holdout-guard.mjs",
    "echo x | tee .claude/settings.json",
    "sed -i s/a/b/ .claude/settings.json",
    "dd if=/dev/null of=.claude/settings.json",
    "find .claude -name '*.mjs' -delete",
    "git checkout HEAD~5 -- .claude/settings.json",
    "git restore .cursor/hooks",
    "cd .claude && rm settings.json",
    "cd .claude/hooks; rm shell-command.mjs",
  ]);
});

describe("PowerShell may not either", { concurrency: 8 }, () => {
  expect(
    "deny",
    [
      "Remove-Item .claude\\settings.json",
      "Remove-Item -Recurse -Force .\\.claude",
      "ri .cursor -r",
      "del .cursor\\hooks.json",
      "erase .Claude\\Hooks\\holdout-guard.mjs",
      "Move-Item .claude\\hooks C:\\temp\\h",
      "Rename-Item .claude old",
      "Clear-Content .claude\\settings.json",
      "Set-Content .claude\\settings.json '{}'",
      "'{}' | Out-File .claude\\settings.json",
      "'' > .claude\\settings.json",
      "Add-Content -Path .cursor\\hooks.json -Value x",
      "New-Item -ItemType File -Force .claude\\settings.json",
      "Copy-Item x.json .claude\\settings.json -Force",
      "Copy-Item -Destination .claude\\settings.json -Path x.json",
      "Get-ChildItem .cursor\\hooks | Remove-Item",
      "Set-Location .claude; Remove-Item settings.json",
    ],
    normalizeShellCommand,
  );
});

describe("reading the guards and ordinary work stay allowed", { concurrency: 8 }, () => {
  expect("allow", [
    "cat .cursor/hooks.json",
    "cat .claude/settings.json",
    "cat .claude/settings.json > /tmp/copy.json",
    "ls .claude/hooks 2>/dev/null",
    "cp .claude/settings.json /tmp/settings-copy.json",
    "cp -r .claude/hooks /tmp/hooks-copy",
    "grep -r deny .cursor/hooks",
    "git diff .claude/settings.json",
    "git add .claude/hooks/shell-command.mjs",
    "node --test .cursor/hooks/tests/protect-ratchet.test.mjs",
    "rm -rf node_modules",
    "rm -rf .cursor-cache",
    "rm -rf .claude/worktrees/old",
    "mv .cursor/skills/tdd .claude/skills/tdd",
    "git mv .cursor/skills .claude/skills",
    "rm /tmp/x && cat .claude/settings.json",
    "cd .claude && ls",
  ]);
});

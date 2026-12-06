// Temporary: proves the hooks in .claude/hooks are the ones .cursor/hooks.json ran (harness-v2
// ticket 04). It leaves together with .cursor/hooks, .cursor/hooks.json and
// .claude/hooks/cursor-ratchet.mjs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const OLD_RUNNER = join(REPO, ".claude/hooks/cursor-ratchet.mjs");
const NEW_RUNNER = join(REPO, ".claude/hooks/ratchets.mjs");
const SHARED_DB = "postgresql://seed@db.lane.example:5432/kit";

const oldList = JSON.parse(readFileSync(join(REPO, ".cursor/hooks.json"), "utf8")).hooks
  .beforeShellExecution;
const newList = JSON.parse(
  readFileSync(join(REPO, ".claude/hooks/ratchets.json"), "utf8"),
).ratchets;

function run(runner, command, { tool = "Bash", env = {} } = {}) {
  const base = { ...process.env };
  delete base.DATABASE_URL;
  const payload = JSON.stringify({ tool_name: tool, cwd: REPO, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner], { cwd: REPO, env: { ...base, ...env } });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, reason: stderr.trim() }));
    child.stdin.end(payload);
  });
}

test("the same hooks, in the same order", () => {
  assert.deepEqual(
    newList,
    oldList.map((hook) => hook.command.replace(/^bash \.cursor\/hooks\//, "")),
  );
});

test("every old hook was fail-closed", () => {
  assert.ok(oldList.every((hook) => hook.failClosed === true));
});

test("each new hook is a copy of the old one", () => {
  // The one edit: the Danish-identifier hook loads its word list from the new place.
  const moved = (text) => text.replaceAll(".cursor/hooks/lib/", ".claude/hooks/lib/");
  // A checkout may give the two copies different line endings; git stores both with LF.
  const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
  for (const script of [...newList, "lib/danish-code-identifiers.mjs"]) {
    const before = read(join(REPO, ".cursor/hooks", script));
    const now = read(join(REPO, ".claude/hooks", script));
    assert.equal(now, moved(before), script);
  }
});

describe("each new hook, crashing or printing nothing, is a deny", { concurrency: 4 }, () => {
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "hook-parity-")));
  after(() => rmSync(scratch, { recursive: true, force: true }));
  const failures = { silent: "exit 0\n", crash: 'echo \'{"permission":"allow"}\'\nexit 1\n' };
  for (const script of newList) {
    for (const [kind, body] of Object.entries(failures)) {
      test(`${script} ${kind}`, async () => {
        const hooks = join(scratch, `${script}-${kind}`, ".claude/hooks");
        cpSync(join(REPO, ".claude/hooks"), hooks, { recursive: true });
        writeFileSync(join(hooks, script), body);
        const { status, reason } = await run(join(hooks, "ratchets.mjs"), "git status");
        assert.equal(status, 2);
        assert.match(reason, new RegExp(`no verdict: ${script.replace(".", "\\.")}`));
      });
    }
  }
});

describe("old and new hooks give the same verdict", { concurrency: 4 }, () => {
  const cases = [
    ["git status", "allow"],
    ["ls -la", "allow"],
    ["node --test scripts/tests/run-ratchets.test.mjs", "allow"],
    ["cat .claude/settings.json", "allow"],
    ["gh pr checks 1", "allow"],
    ["gh pr create --base development --title x", "allow"],
    ["sleep 2", "allow"],
    ["git add README.md", "allow"],
    ["Get-ChildItem -Force", "allow", { tool: "PowerShell" }],
    ["Remove-Item -Recurse -Force node_modules", "allow", { tool: "PowerShell" }],
    ["git push --force origin x", "deny"],
    ["git clean -fd", "deny"],
    ["git reset --hard", "deny"],
    ["rm -rf .github", "deny"],
    ["rm .claude/settings.json", "deny"],
    ["rm .cursor/hooks.json", "deny"],
    ["Remove-Item .claude\\settings.json", "deny", { tool: "PowerShell" }],
    ["Remove-Item -Recurse .cursor\\hooks", "deny", { tool: "PowerShell" }],
    ["gh pr create --title x", "deny"],
    ["gh pr create --base production --title x", "deny"],
    ["sleep 60", "deny"],
    ["Start-Sleep -Seconds 60", "deny", { tool: "PowerShell" }],
    ["gh pr checks 1 --watch", "deny"],
    ["curl -X POST https://coolify.example/api/v1/services/abc/restart", "deny"],
    ["echo x > seed/mcp/proof-output/x.json", "deny"],
    ["echo x > .cursor/getmcptools-evidence/x.json", "deny"],
    ["git commit -m 'KIT-34 340 squad rows'", "deny"],
    ["DATABASE_URL=postgresql://localhost:5432/kit node seed/apify/dist/cli.js", "deny"],
    ["pnpm test", "deny", { env: { DATABASE_URL: SHARED_DB } }],
    ["pnpm --filter @kit/seed-apify test", "deny", { env: { DATABASE_URL: SHARED_DB } }],
  ];
  for (const [command, verdict, options] of cases) {
    test(`${verdict}: ${command}`, async () => {
      const [before, now] = await Promise.all([
        run(OLD_RUNNER, command, options),
        run(NEW_RUNNER, command, options),
      ]);
      assert.deepEqual(now, before);
      assert.equal(now.status, verdict === "allow" ? 0 : 2, now.reason);
    });
  }
});

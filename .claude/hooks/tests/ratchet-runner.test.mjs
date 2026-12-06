// The runner's contract with stand-in hooks: which hooks run for which reading, which verdict
// wins, and what counts as a deny. Each test gets its own copy of the runner, so they can run
// side by side without swapping a shared hook list.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), "..");
let scratch;
let copies = 0;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-contract-")));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

// Writes each reading it gets to a file of its own under $RATCHET_TEST_LOG/<name>/, then allows.
const recording = (name) => `INPUT=$(cat)
mkdir -p "$RATCHET_TEST_LOG/${name}"
printf '%s' "$INPUT" > "$(mktemp "$RATCHET_TEST_LOG/${name}/XXXXXX")"
printf '%s\\n' '{"permission":"allow"}'
`;
const denying = (reason, delay = 0) => `cat >/dev/null
sleep ${delay}
printf '%s\\n' '{"permission":"deny","agent_message":"${reason}"}'
exit 2
`;
const ALLOW = `cat >/dev/null\nprintf '%s\\n' '{"permission":"allow"}'\n`;

/** A copy of the runner whose list holds `hooks` ({ script: body }) in order. */
function runnerWith(hooks) {
  copies += 1;
  const root = join(scratch, `copy-${copies}`);
  const folder = join(root, ".claude/hooks");
  mkdirSync(folder, { recursive: true });
  for (const file of ["ratchets.mjs", "shell-command.mjs"]) {
    cpSync(join(HOOKS, file), join(folder, file));
  }
  for (const [script, body] of Object.entries(hooks)) {
    writeFileSync(join(folder, script), body);
  }
  writeFileSync(join(folder, "ratchets.json"), JSON.stringify({ ratchets: Object.keys(hooks) }));
  const log = join(root, "log");
  mkdirSync(log);
  return { root, runner: join(folder, "ratchets.mjs"), log };
}

function run({ runner, root, log }, command, { tool = "Bash", env = {} } = {}) {
  const payload = JSON.stringify({ tool_name: tool, cwd: root, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, [runner], {
      env: { ...process.env, RATCHET_TEST_LOG: log, ...env },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) =>
      resolve({ status, stderr: stderr.trim(), seconds: (Date.now() - started) / 1000 }),
    );
    child.stdin.end(payload);
  });
}

/** The commands each recording hook read, sorted: { hook: [command, ...] }. */
function readingsOf({ log }) {
  const seen = {};
  for (const hook of readdirSync(log)) {
    seen[hook] = readdirSync(join(log, hook))
      .map((file) => JSON.parse(readFileSync(join(log, hook, file), "utf8")).tool_input.command)
      .sort();
  }
  return seen;
}

const RECORDERS = ["one", "two", "three", "four", "five"];
const recorders = () =>
  Object.fromEntries(RECORDERS.map((name) => [`${name}.sh`, recording(name)]));
const everyHook = (commands) => Object.fromEntries(RECORDERS.map((name) => [name, commands]));

describe("every hook runs for every reading", { concurrency: 4 }, () => {
  test("a Bash command is read once by every hook", async () => {
    const copy = runnerWith(recorders());
    assert.equal((await run(copy, "ls scripts")).status, 0);
    assert.deepEqual(readingsOf(copy), everyHook(["ls scripts"]));
  });

  test("a PowerShell command with a backslash is read twice by every hook", async () => {
    const copy = runnerWith(recorders());
    const result = await run(copy, "Get-ChildItem scripts\\tests", { tool: "PowerShell" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      readingsOf(copy),
      everyHook(["Get-ChildItem scripts/tests", "Get-ChildItem scripts\\tests"]),
    );
  });

  test("no text in the command keeps a hook from running", async () => {
    for (const command of ["git push", "echo deny", "", "# allow", "Remove-Item x"]) {
      const copy = runnerWith(recorders());
      const result = await run(copy, command, { tool: "Bash" });
      assert.equal(result.status, 0, `${command}: ${result.stderr}`);
      if (command) {
        assert.deepEqual(readingsOf(copy), everyHook([command]), command);
      }
    }
  });

  test("the same command twice is judged twice", async () => {
    const copy = runnerWith(recorders());
    await run(copy, "ls");
    await run(copy, "ls");
    assert.deepEqual(readingsOf(copy), everyHook(["ls", "ls"]));
  });

  test("no verdict is kept from one command to the next", async () => {
    const guard = `INPUT=$(cat)
case "$INPUT" in *forbidden*) printf '%s\\n' '{"permission":"deny","agent_message":"forbidden"}'; exit 2;; esac
printf '%s\\n' '{"permission":"allow"}'
`;
    const copy = runnerWith({ "guard.sh": guard });
    assert.equal((await run(copy, "echo forbidden")).status, 2);
    assert.equal((await run(copy, "echo fine")).status, 0);
    assert.equal((await run(copy, "echo forbidden")).status, 2);
  });
});

describe("the first hook in the list gives the reason", { concurrency: 4 }, () => {
  test("when two deny, the earlier one's reason is shown, every time", async () => {
    // The first answers last, so a runner that reports the fastest deny shows the wrong one.
    const copy = runnerWith({
      "allow.sh": ALLOW,
      "slow.sh": denying("first in the list", 1),
      "fast.sh": denying("second in the list"),
    });
    for (let i = 0; i < 5; i += 1) {
      const result = await run(copy, "ls");
      assert.equal(result.status, 2);
      assert.equal(result.stderr, "first in the list");
    }
  });

  test("the reading as written comes before the rewritten one", async () => {
    const guard = (needle, reason) => `INPUT=$(cat)
case "$INPUT" in *'${needle}'*) sleep 1; printf '%s\\n' '{"permission":"deny","agent_message":"${reason}"}'; exit 2;; esac
printf '%s\\n' '{"permission":"allow"}'
`;
    // Both readings deny; the rewritten one answers first.
    const copy = runnerWith({
      "a.sh": guard("x\\\\y", "as written"),
      "b.sh": guard("x/y", "rewritten"),
    });
    for (let i = 0; i < 3; i += 1) {
      const result = await run(copy, "Get-Item x\\y", { tool: "PowerShell" });
      assert.equal(result.status, 2);
      assert.equal(result.stderr, "as written");
    }
  });
});

describe("a hook without a readable allow is a deny", { concurrency: 4 }, () => {
  const cases = {
    "a hook that cannot start": ["missing.sh", null],
    "a hook printing null": ["null.sh", "cat >/dev/null\necho null\n"],
    "a hook printing a list": ["list.sh", "cat >/dev/null\necho '[1]'\n"],
    "a hook printing allow but exiting 2": [
      "liar.sh",
      `cat >/dev/null\nprintf '%s\\n' '{"permission":"allow"}'\nexit 2\n`,
    ],
  };
  for (const [name, [script, body]] of Object.entries(cases)) {
    test(name, async () => {
      const hooks = { "allow.sh": ALLOW };
      if (body !== null) {
        hooks[script] = body;
      }
      const copy = runnerWith(hooks);
      if (body === null) {
        const list = join(copy.root, ".claude/hooks/ratchets.json");
        writeFileSync(list, JSON.stringify({ ratchets: ["allow.sh", script] }));
      }
      const result = await run(copy, "ls");
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, new RegExp(`Ratchet .*${script.replace(".", "\\.")}`));
    });
  }
});

describe("a hook that does not answer in time is a deny", { concurrency: 4 }, () => {
  const sleeper = (seconds) =>
    `cat >/dev/null\nsleep ${seconds}\nprintf '%s\\n' '{"permission":"allow"}'\n`;

  test("within the runner's limit", async () => {
    // The slow hook comes first: under load the quick one may time out too.
    const copy = runnerWith({ "slow.sh": sleeper(8), "allow.sh": ALLOW });
    const result = await run(copy, "ls", { env: { KC_RATCHET_TIMEOUT_MS: "1000" } });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /did not answer within 1 s: slow\.sh/);
    assert.ok(result.seconds < 7, `answered after ${result.seconds} s`);
  });

  test("the limit can be lowered but never raised past 60 s, under Claude Code's 600 s", async () => {
    // Claude Code lets a PreToolUse command hook run 600 s by default and lets the tool run when
    // it times out (https://code.claude.com/docs/en/hooks, read 2026-12-06).
    const copy = runnerWith({ "slow.sh": sleeper(100) });
    const result = await run(copy, "ls", { env: { KC_RATCHET_TIMEOUT_MS: "900000" } });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /did not answer within 60 s: slow\.sh/);
    assert.ok(result.seconds < 90, `answered after ${result.seconds} s`);
  });
});

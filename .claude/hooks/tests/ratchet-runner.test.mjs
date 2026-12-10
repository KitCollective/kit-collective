// The runner's contract with stand-in hooks: which hooks run for which reading, which verdict
// wins, and what counts as a deny. Each test gets its own copy of the runner, so they can run
// side by side without swapping a shared hook list.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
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
// The whole file is run again with the Hook log unwritable ("file"), with its module left out
// ("missing") and with a module whose functions throw ("throws"): no existing test may change for
// any of them (ops/01).
const LOG_MODE = process.env.KC_TEST_HOOK_LOG;
const BROKEN_LOG = `export function record() { throw new Error("broken"); }
export function describe() { throw new Error("broken"); }
`;
let scratch;
let copies = 0;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-contract-")));
  writeFileSync(join(scratch, "a-file-not-a-folder"), "not a folder");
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
  if (LOG_MODE === "throws") {
    mkdirSync(join(folder, "lib"));
    writeFileSync(join(folder, "lib/hook-log.mjs"), BROKEN_LOG);
  } else if (LOG_MODE !== "missing") {
    mkdirSync(join(folder, "lib"), { recursive: true });
    cpSync(join(HOOKS, "lib/hook-log.mjs"), join(folder, "lib/hook-log.mjs"));
  }
  mkdirSync(join(root, ".git"));
  for (const [script, body] of Object.entries(hooks)) {
    writeFileSync(join(folder, script), body);
  }
  writeFileSync(join(folder, "ratchets.json"), JSON.stringify({ ratchets: Object.keys(hooks) }));
  const log = join(root, "log");
  mkdirSync(log);
  return { root, runner: join(folder, "ratchets.mjs"), log, logDir: join(root, "hook-log") };
}

function run({ runner, root, log, logDir }, command, { tool = "Bash", env = {} } = {}) {
  const payload = JSON.stringify({
    session_id: "s-test",
    tool_name: tool,
    cwd: root,
    tool_input: { command },
  });
  const hookLog = LOG_MODE === "file" ? join(scratch, "a-file-not-a-folder") : logDir;
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, [runner], {
      env: { ...process.env, RATCHET_TEST_LOG: log, KC_HOOK_LOG_DIR: hookLog, ...env },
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

/** Every Hook log line the copy wrote, in the order written. */
function hookLog({ logDir }) {
  if (!existsSync(logDir)) {
    return [];
  }
  return readdirSync(logDir)
    .flatMap((day) => readFileSync(join(logDir, day), "utf8").split("\n"))
    .filter(Boolean)
    .map((line) => JSON.parse(line));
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

// The Hook log (ops/01, seam 1): one line per ratchet and reading, and no effect on any answer.
describe("the runner writes one Hook log line per ratchet and reading", {
  concurrency: 4,
  skip: LOG_MODE !== undefined,
}, () => {
  const byHook = (lines) =>
    lines.toSorted((a, b) => `${a.hook}${a.reading}`.localeCompare(`${b.hook}${b.reading}`));

  test("an allowing ratchet writes allow with its time, read once", async () => {
    const copy = runnerWith({ "allow.sh": ALLOW });
    assert.equal((await run(copy, "ls scripts")).status, 0);
    const [line, ...rest] = hookLog(copy);
    assert.equal(rest.length, 0);
    assert.equal(line.verdict, "allow");
    assert.equal(line.hook, "allow.sh");
    assert.equal(line.reading, "once");
    assert.equal(line.event, "PreToolUse");
    assert.equal(line.tool, "Bash");
    assert.equal(line.session, "s-test");
    assert.equal(line.command, "ls scripts");
    assert.equal(line.checkout, copy.root);
    assert.equal(line.reason, "");
    assert.equal(typeof line.ms, "number");
    assert.ok(line.ms >= 0 && line.ms < 30_000, `ms ${line.ms}`);
  });

  test("a PowerShell command that the rewrite changes is written once and twice per ratchet", async () => {
    const copy = runnerWith({ "a.sh": ALLOW, "b.sh": ALLOW });
    const command = "Get-ChildItem scripts\\tests";
    assert.equal((await run(copy, command, { tool: "PowerShell" })).status, 0);
    const lines = byHook(hookLog(copy));
    assert.deepEqual(
      lines.map((line) => `${line.hook} ${line.reading}`),
      ["a.sh once", "a.sh twice", "b.sh once", "b.sh twice"],
    );
    for (const line of lines) {
      assert.equal(line.command, command, "the original text on both readings");
      assert.equal(line.tool, "PowerShell");
      assert.equal(line.verdict, "allow");
    }
  });

  test("a PowerShell command that the rewrite leaves as it is is written once only", async () => {
    const copy = runnerWith({ "a.sh": ALLOW, "b.sh": ALLOW });
    assert.equal((await run(copy, "Get-Date", { tool: "PowerShell" })).status, 0);
    assert.deepEqual(
      byHook(hookLog(copy)).map((line) => `${line.hook} ${line.reading}`),
      ["a.sh once", "b.sh once"],
    );
  });

  test("a ratchet that denies with exit 2 writes deny and the first line of its message", async () => {
    const copy = runnerWith({
      "allow.sh": ALLOW,
      "deny.sh": `cat >/dev/null
printf '%s\\n' '{"permission":"deny","agent_message":"first line\\nsecond line"}'
exit 2
`,
    });
    const result = await run(copy, "echo forbidden");
    assert.equal(result.status, 2);
    const lines = byHook(hookLog(copy));
    assert.deepEqual(
      lines.map((line) => `${line.hook} ${line.verdict}`),
      ["allow.sh allow", "deny.sh deny"],
    );
    assert.equal(lines[1].reason, "first line");
    assert.equal(lines[0].reason, "");
  });

  const cases = {
    "a ratchet that prints nothing": ["cat >/dev/null\n", {}],
    "a ratchet that crashes": ["cat >/dev/null\necho boom >&2\nexit 134\n", {}],
    "a ratchet that prints allow and exits 2": [
      `cat >/dev/null\nprintf '%s\\n' '{"permission":"allow"}'\nexit 2\n`,
      {},
    ],
    "a ratchet that does not answer in time": [
      `cat >/dev/null\nsleep 8\nprintf '%s\\n' '{"permission":"allow"}'\n`,
      { KC_RATCHET_TIMEOUT_MS: "1000" },
    ],
  };
  for (const [name, [body, env]] of Object.entries(cases)) {
    test(`${name} writes no-verdict, and the runner denies as before`, async () => {
      const copy = runnerWith({ "odd.sh": body });
      const result = await run(copy, "ls", { env });
      assert.equal(result.status, 2, result.stderr);
      const said = /^Ratchet hook (gave no verdict|did not answer within 1 s): odd\.sh$/;
      assert.match(result.stderr, said);
      const [line, ...rest] = hookLog(copy);
      assert.equal(rest.length, 0);
      assert.equal(line.verdict, "no-verdict");
      assert.equal(line.hook, "odd.sh");
      assert.equal(typeof line.ms, "number");
      assert.match(line.reason, said);
    });
  }

  test("a ratchet that cannot be started writes no-verdict", async () => {
    const copy = runnerWith({ "allow.sh": ALLOW });
    writeFileSync(
      join(copy.root, ".claude/hooks/ratchets.json"),
      JSON.stringify({ ratchets: ["allow.sh", "missing.sh"] }),
    );
    const result = await run(copy, "ls");
    assert.equal(result.status, 2, result.stderr);
    const verdicts = Object.fromEntries(hookLog(copy).map((line) => [line.hook, line.verdict]));
    assert.deepEqual(verdicts, { "allow.sh": "allow", "missing.sh": "no-verdict" });
  });

  // A list entry without `.sh` is a hook module run in the runner's worker thread (harness-v2/63).
  /** A copy whose list holds the entries in order: scripts by name, modules by their source. */
  function mixedRunner(entries) {
    const copy = runnerWith({});
    const folder = join(copy.root, ".claude/hooks");
    for (const [entry, body] of Object.entries(entries)) {
      writeFileSync(join(folder, entry.endsWith(".sh") ? entry : `${entry}.mjs`), body);
    }
    writeFileSync(
      join(folder, "ratchets.json"),
      JSON.stringify({ ratchets: Object.keys(entries) }),
    );
    return copy;
  }

  test("a module that allows writes allow, and one that denies writes deny with its first line", async () => {
    const copy = mixedRunner({
      yes: "export function judge() { return null; }\n",
      no: `export function judge() { return "first line\\nsecond line"; }\n`,
    });
    const result = await run(copy, "echo forbidden");
    assert.equal(result.status, 2);
    assert.equal(result.stderr, "first line\nsecond line");
    const lines = byHook(hookLog(copy));
    assert.deepEqual(
      lines.map((line) => `${line.hook} ${line.reading} ${line.verdict} ${line.reason}`),
      ["no once deny first line", "yes once allow "],
    );
    for (const line of lines) {
      assert.equal(line.command, "echo forbidden");
      assert.ok(line.ms >= 0 && line.ms < 30_000, `ms ${line.ms}`);
    }
  });

  test("a module is written once and twice for a PowerShell command the rewrite changes", async () => {
    const copy = mixedRunner({ yes: "export function judge() { return null; }\n" });
    assert.equal(
      (await run(copy, "Get-ChildItem scripts\\tests", { tool: "PowerShell" })).status,
      0,
    );
    assert.deepEqual(
      byHook(hookLog(copy)).map((line) => `${line.hook} ${line.reading} ${line.verdict}`),
      ["yes once allow", "yes twice allow"],
    );
  });

  const odd = {
    "a module that throws": [
      `export function judge() { throw new Error("boom"); }\n`,
      {},
      /^Ratchet hook failed: odd: boom$/,
    ],
    "a module that answers an empty reason": [
      `export function judge() { return ""; }\n`,
      {},
      /^Ratchet hook gave no verdict: odd$/,
    ],
    "a module that answers nothing": [
      `export function judge() {}\n`,
      {},
      /^Ratchet hook gave no verdict: odd$/,
    ],
    "a module that cannot be loaded": [
      `export function judge( {\n`,
      {},
      /^Ratchet hook failed: odd: /,
    ],
    "a module whose promise never settles and ends the thread": [
      "export function judge() { return new Promise(() => {}); }\n",
      {},
      /^Ratchet hook gave no verdict: odd$/,
    ],
    "a module that does not answer in time": [
      "export function judge() { return new Promise(() => setInterval(() => {}, 1000)); }\n",
      { KC_RATCHET_TIMEOUT_MS: "1000" },
      /^Ratchet hook did not answer within 1 s: odd$/,
    ],
  };
  for (const [name, [body, env, said]] of Object.entries(odd)) {
    test(`${name} writes no-verdict, and the runner denies as before`, async () => {
      const copy = mixedRunner({ odd: body });
      const result = await run(copy, "ls", { env });
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, said);
      const [line, ...rest] = hookLog(copy);
      assert.equal(rest.length, 0);
      assert.equal(line.verdict, "no-verdict");
      assert.equal(line.hook, "odd");
      assert.equal(typeof line.ms, "number");
      assert.match(line.reason, said);
    });
  }

  test("a module and a script in one list are each written", async () => {
    const copy = mixedRunner({
      yes: "export function judge() { return null; }\n",
      "allow.sh": ALLOW,
    });
    assert.equal((await run(copy, "ls")).status, 0);
    assert.deepEqual(
      byHook(hookLog(copy)).map((line) => `${line.hook} ${line.verdict}`),
      ["allow.sh allow", "yes allow"],
    );
  });
});

// Run again with the Hook log unwritable and with its module left out: every test of this file
// holds unchanged, so a log that cannot be written never changes a verdict.
if (LOG_MODE === undefined) {
  describe("every test of this file holds when the Hook log cannot be written or loaded", () => {
    const modes = { file: "folder a file", missing: "module left out", throws: "module throwing" };
    for (const [mode, name] of Object.entries(modes)) {
      test(`the file again with the Hook log ${name}`, async () => {
        const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
          env: { ...env, KC_TEST_HOOK_LOG: mode },
          stdio: ["ignore", "pipe", "pipe"],
        });
        let output = "";
        child.stdout.on("data", (chunk) => {
          output += chunk;
        });
        child.stderr.on("data", (chunk) => {
          output += chunk;
        });
        const status = await new Promise((done) => child.on("close", done));
        const failed = output.split("\n").filter((line) => /^\s*not ok/.test(line));
        assert.equal(status, 0, failed.join("\n"));
      });
    }
  });
}

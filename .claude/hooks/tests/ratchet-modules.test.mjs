// harness-v2/63: the runner's contract with hook modules, the hooks it loads into its own process
// instead of starting one per hook. A list entry without `.sh` names the module <entry>.mjs beside
// the runner. Each test gets its own copy of the runner, as in ratchet-runner.test.mjs.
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
const REPO = join(HOOKS, "..", "..");
let scratch;
let copies = 0;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "ratchet-modules-")));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

// Writes each reading it gets, with the process and thread that judged it, to a file of its own
// under $RATCHET_TEST_LOG/<name>/, then allows.
const recording = (name) => `import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { threadId } from "node:worker_threads";
let count = 0;
export function judge(reading) {
  const dir = join(process.env.RATCHET_TEST_LOG, ${JSON.stringify(name)});
  mkdirSync(dir, { recursive: true });
  count += 1;
  writeFileSync(join(dir, \`\${process.pid}-\${threadId}-\${count}-\${Math.random()}\`),
    JSON.stringify({ reading, pid: process.pid }));
  return null;
}
`;
const denying = (reason, delay = 0) => `export async function judge() {
  await new Promise((resolve) => setTimeout(resolve, ${delay}));
  return ${JSON.stringify(reason)};
}
`;
const ALLOW = "export function judge() { return null; }\n";
const ALLOW_SH = `cat >/dev/null\nprintf '%s\\n' '{"permission":"allow"}'\n`;
const DENY_SH = (reason) => `cat >/dev/null
printf '%s\\n' '{"permission":"deny","agent_message":"${reason}"}'
exit 2
`;

/** A copy of the runner whose list holds `hooks` ({ entry: body }) in order. */
function runnerWith(hooks) {
  copies += 1;
  const root = join(scratch, `copy-${copies}`);
  const folder = join(root, ".claude/hooks");
  mkdirSync(folder, { recursive: true });
  for (const file of ["ratchets.mjs", "shell-command.mjs"]) {
    cpSync(join(HOOKS, file), join(folder, file));
  }
  for (const [entry, body] of Object.entries(hooks)) {
    if (body !== null) {
      writeFileSync(join(folder, entry.endsWith(".sh") ? entry : `${entry}.mjs`), body);
    }
  }
  writeFileSync(join(folder, "ratchets.json"), JSON.stringify({ ratchets: Object.keys(hooks) }));
  const log = join(root, "log");
  mkdirSync(log);
  return { root, runner: join(folder, "ratchets.mjs"), log };
}

function run({ runner, root, log }, command, { tool = "Bash", env = {}, base = process.env } = {}) {
  const payload = JSON.stringify({ tool_name: tool, cwd: root, tool_input: { command } });
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, [runner], {
      env: { ...base, RATCHET_TEST_LOG: log, ...env },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) =>
      resolve({
        status,
        stderr: stderr.trim(),
        pid: child.pid,
        seconds: (Date.now() - started) / 1000,
      }),
    );
    child.stdin.end(payload);
  });
}

/** What each recording hook read: { hook: [{ command, pid }, ...] }, commands sorted. */
function recordsOf({ log }) {
  const seen = {};
  for (const hook of readdirSync(log)) {
    seen[hook] = readdirSync(join(log, hook))
      .map((file) => JSON.parse(readFileSync(join(log, hook, file), "utf8")))
      .map(({ reading, pid }) => ({ command: JSON.parse(reading).tool_input.command, pid }))
      .sort((a, b) => a.command.localeCompare(b.command));
  }
  return seen;
}

const commandsOf = (copy) =>
  Object.fromEntries(
    Object.entries(recordsOf(copy)).map(([hook, records]) => [
      hook,
      records.map((record) => record.command),
    ]),
  );

const RECORDERS = ["one", "two", "three", "four", "five"];
const recorders = () => Object.fromEntries(RECORDERS.map((name) => [name, recording(name)]));
const everyHook = (commands) => Object.fromEntries(RECORDERS.map((name) => [name, commands]));

describe("hook modules run inside the runner's process", { concurrency: 4 }, () => {
  test("every hook module judges in the runner's own process", async () => {
    const copy = runnerWith(recorders());
    const result = await run(copy, "Get-ChildItem scripts\\tests", { tool: "PowerShell" });
    assert.equal(result.status, 0, result.stderr);
    const records = Object.values(recordsOf(copy)).flat();
    assert.equal(records.length, RECORDERS.length * 2);
    for (const record of records) {
      assert.equal(record.pid, result.pid, "a hook module was judged in another process");
    }
  });

  test("the hook list names only modules", () => {
    const { ratchets } = JSON.parse(readFileSync(join(HOOKS, "ratchets.json"), "utf8"));
    assert.ok(ratchets.length > 0);
    for (const entry of ratchets) {
      assert.doesNotMatch(entry, /\.sh$/, `${entry} is started as a process of its own`);
      assert.ok(readdirSync(HOOKS).includes(`${entry}.mjs`), `${entry}.mjs is missing`);
    }
  });

  test("the real hooks judge a harmless command without starting any program", async () => {
    // No PATH and no Git bash: a hook that started bash, node or git could not answer.
    const base = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !/^(path|claude_code_git_bash_path|exepath)$/i.test(name),
      ),
    );
    const copy = { runner: join(HOOKS, "ratchets.mjs"), root: REPO, log: scratch };
    for (const [tool, command] of [
      ["Bash", "ls scripts/tests"],
      ["PowerShell", "Get-ChildItem scripts\\tests"],
    ]) {
      const result = await run(copy, command, { tool, base, env: { PATH: "" } });
      assert.equal(result.status, 0, `${tool}: ${result.stderr}`);
    }
  });
});

describe("every hook module runs for every reading", { concurrency: 4 }, () => {
  test("a Bash command is read once by every hook", async () => {
    const copy = runnerWith(recorders());
    assert.equal((await run(copy, "ls scripts")).status, 0);
    assert.deepEqual(commandsOf(copy), everyHook(["ls scripts"]));
  });

  test("a PowerShell command with a backslash is read twice by every hook", async () => {
    const copy = runnerWith(recorders());
    const result = await run(copy, "Get-ChildItem scripts\\tests", { tool: "PowerShell" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      commandsOf(copy),
      everyHook(["Get-ChildItem scripts/tests", "Get-ChildItem scripts\\tests"]),
    );
  });

  test("no text in the command keeps a hook from running", async () => {
    for (const command of ["git push", "echo deny", "# allow", "Remove-Item x", "exit 2"]) {
      const copy = runnerWith(recorders());
      const result = await run(copy, command);
      assert.equal(result.status, 0, `${command}: ${result.stderr}`);
      assert.deepEqual(commandsOf(copy), everyHook([command]), command);
    }
  });

  test("the same command twice is judged twice", async () => {
    const copy = runnerWith(recorders());
    await run(copy, "ls");
    await run(copy, "ls");
    assert.deepEqual(commandsOf(copy), everyHook(["ls", "ls"]));
  });

  test("no verdict is kept from one command to the next", async () => {
    const guard = `export function judge(reading) {
  return JSON.parse(reading).tool_input.command.includes("forbidden") ? "forbidden" : null;
}
`;
    const copy = runnerWith({ guard });
    assert.equal((await run(copy, "echo forbidden")).status, 2);
    assert.equal((await run(copy, "echo fine")).status, 0);
    assert.equal((await run(copy, "echo forbidden")).status, 2);
  });

  test("a module and a script in one list both judge every reading", async () => {
    const script = `INPUT=$(cat)
mkdir -p "$RATCHET_TEST_LOG/script"
printf '%s' "$INPUT" > "$(mktemp "$RATCHET_TEST_LOG/script/XXXXXX")"
printf '%s\\n' '{"permission":"allow"}'
`;
    const copy = runnerWith({ module: recording("module"), "script.sh": script });
    const result = await run(copy, "Get-Item x\\y", { tool: "PowerShell" });
    assert.equal(result.status, 0, result.stderr);
    const read = (hook, command) =>
      readdirSync(join(copy.log, hook))
        .map((file) => command(JSON.parse(readFileSync(join(copy.log, hook, file), "utf8"))))
        .sort();
    assert.deepEqual(
      read("script", (payload) => payload.tool_input.command),
      ["Get-Item x/y", "Get-Item x\\y"],
    );
    assert.deepEqual(
      read("module", (record) => JSON.parse(record.reading).tool_input.command),
      ["Get-Item x/y", "Get-Item x\\y"],
    );
  });
});

describe("the first hook module in the list gives the reason", { concurrency: 4 }, () => {
  test("when two deny, the earlier one's reason is shown, every time", async () => {
    // The first answers last, so a runner that reports the fastest deny shows the wrong one.
    const copy = runnerWith({
      allow: ALLOW,
      slow: denying("first in the list", 300),
      fast: denying("second in the list"),
    });
    for (let i = 0; i < 5; i += 1) {
      const result = await run(copy, "ls");
      assert.equal(result.status, 2);
      assert.equal(result.stderr, "first in the list");
    }
  });

  test("between a module and a script, list order decides", async () => {
    const moduleFirst = runnerWith({
      slow: denying("the module", 300),
      "script.sh": DENY_SH("the script"),
    });
    const scriptFirst = runnerWith({ "script.sh": DENY_SH("the script"), fast: denying("x") });
    for (let i = 0; i < 3; i += 1) {
      assert.equal((await run(moduleFirst, "ls")).stderr, "the module");
      assert.equal((await run(scriptFirst, "ls")).stderr, "the script");
    }
  });

  test("the reading as written comes before the rewritten one", async () => {
    const guard = (needle, reason) => `export async function judge(reading) {
  if (!reading.includes(${JSON.stringify(needle)})) return null;
  await new Promise((resolve) => setTimeout(resolve, 300));
  return ${JSON.stringify(reason)};
}
`;
    // Both readings deny; the rewritten one answers first.
    const copy = runnerWith({
      a: guard(JSON.stringify("x\\y").slice(1, -1), "as written"),
      b: guard("x/y", "rewritten"),
    });
    for (let i = 0; i < 3; i += 1) {
      const result = await run(copy, "Get-Item x\\y", { tool: "PowerShell" });
      assert.equal(result.status, 2);
      assert.equal(result.stderr, "as written");
    }
  });
});

describe("a hook module without a readable answer is a deny", { concurrency: 4 }, () => {
  const cases = {
    "a missing module": null,
    "a module that does not load": "export function judge( {\n",
    "a module without judge": "export const verdict = null;\n",
    "a judge that throws": "export function judge() { throw new Error('boom'); }\n",
    "a judge that rejects": "export async function judge() { throw new Error('boom'); }\n",
    "a judge that answers nothing": "export function judge() {}\n",
    "a judge that answers an empty reason": "export function judge() { return ''; }\n",
    "a judge that answers a verdict object":
      "export function judge() { return { permission: 'allow' }; }\n",
    "a judge that answers false": "export function judge() { return false; }\n",
    "a module that ends the process": "export function judge() { process.exit(0); }\n",
    "a judge that can never settle": "export function judge() { return new Promise(() => {}); }\n",
    "a module that crashes while another hook judges":
      "export function judge() { setTimeout(() => { throw new Error('late'); }, 10); return new Promise(() => {}); }\n",
  };
  for (const [name, body] of Object.entries(cases)) {
    test(name, async () => {
      const copy = runnerWith({ allow: ALLOW, broken: body, "after.sh": ALLOW_SH });
      const result = await run(copy, "ls");
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /^Ratchet (hook|runner)/);
    });
  }

  test("a hook that does not answer names itself", async () => {
    const copy = runnerWith({ allow: ALLOW, broken: "export function judge() {}\n" });
    const result = await run(copy, "ls");
    assert.equal(result.status, 2);
    assert.equal(result.stderr, "Ratchet hook gave no verdict: broken");
  });
});

describe("a hook module that does not answer in time is a deny", { concurrency: 4 }, () => {
  const cases = {
    "a judge that waits past the limit":
      "export function judge() { return new Promise((resolve) => setTimeout(() => resolve(null), 100_000)); }\n",
    "a judge that never returns": "export function judge() { for (;;) {} }\n",
  };
  for (const [name, body] of Object.entries(cases)) {
    test(name, async () => {
      // The slow hook comes first: under load the quick one may time out too.
      const copy = runnerWith({ slow: body, allow: ALLOW });
      const result = await run(copy, "ls", { env: { KC_RATCHET_TIMEOUT_MS: "1000" } });
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /did not answer within 1 s: slow/);
      assert.ok(result.seconds < 7, `answered after ${result.seconds} s`);
    });
  }
});

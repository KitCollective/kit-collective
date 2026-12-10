import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../../.claude/hooks/shell-command.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(REPO, "scripts/measure-ratchets.mjs");
const BASH = resolveBash({
  platform: process.platform,
  env: process.env,
  exists: existsSync,
  gitExecPath: () => execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(),
});

let scratch;
let hooks; // a stand-in runner and its hook list
let log; // one line per payload the stand-in runner read
let modules; // a stand-in runner whose list holds hook modules (harness-v2/63)

// Logs the tool, the command, the length of the hook list beside it and the verdict of each hook
// the stand-in list does not hold (the measuring command's extras), then allows.
const RUNNER = `
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const input = readFileSync(0, "utf8");
const payload = JSON.parse(input);
const { ratchets } = JSON.parse(readFileSync(join(here, "ratchets.json"), "utf8"));
const verdicts = [];
for (const name of ratchets.filter((name) => !["a.sh", "b.sh", "c.sh", "a", "b"].includes(name))) {
  if (name.endsWith(".sh")) {
    const result = spawnSync(process.env.MEASURE_TEST_BASH, [join(here, name)], {
      input, encoding: "utf8",
    });
    verdicts.push(result.status + " " + result.stdout.trim());
  } else {
    const { judge } = await import(pathToFileURL(join(here, name + ".mjs")).href);
    verdicts.push("module " + JSON.stringify(judge(input)));
  }
}
appendFileSync(process.env.MEASURE_TEST_LOG, JSON.stringify({
  tool: payload.tool_name, command: payload.tool_input.command, hooks: ratchets.length, here,
  verdicts,
}) + "\\n");
if (process.env.MEASURE_TEST_DENY) { process.stderr.write("no\\n"); process.exit(2); }
`;

before(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "measure-ratchets-")));
  hooks = join(scratch, "repo/.claude/hooks");
  mkdirSync(hooks, { recursive: true });
  writeFileSync(join(hooks, "ratchets.mjs"), RUNNER);
  writeFileSync(
    join(hooks, "ratchets.json"),
    JSON.stringify({ ratchets: ["a.sh", "b.sh", "c.sh"] }),
  );
  log = join(scratch, "log.jsonl");
  modules = join(scratch, "modules/.claude/hooks");
  mkdirSync(modules, { recursive: true });
  writeFileSync(join(modules, "ratchets.mjs"), RUNNER);
  writeFileSync(join(modules, "ratchets.json"), JSON.stringify({ ratchets: ["a", "b"] }));
});

after(() => rmSync(scratch, { recursive: true, force: true }));

function measure(args, env = {}, folder = hooks) {
  writeFileSync(log, "");
  const result = spawnSync(
    process.execPath,
    [SCRIPT, "--runner", join(folder, "ratchets.mjs"), "--runs", "3", ...args],
    {
      cwd: REPO,
      encoding: "utf8",
      env: { ...process.env, MEASURE_TEST_LOG: log, MEASURE_TEST_BASH: BASH, ...env },
    },
  );
  const calls = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
  return { ...result, calls };
}

test("prints median, worst, hooks and cores for a command read once and one read twice", () => {
  const { status, stdout, stderr, calls } = measure([]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^hooks: 3$/m);
  assert.match(stdout, new RegExp(`^cores: ${availableParallelism()}$`, "m"));
  assert.match(stdout, /^read once \(Bash\) .*: median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m);
  assert.match(
    stdout,
    /^read twice \(PowerShell\) .*: median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m,
  );
  const bash = calls.filter((call) => call.tool === "Bash");
  const powershell = calls.filter((call) => call.tool === "PowerShell");
  assert.equal(bash.length, 3);
  assert.equal(powershell.length, 3);
  assert.ok(
    powershell.every((call) => call.command.includes("\\")),
    "a backslash path",
  );
  assert.ok(bash.every((call) => !call.command.includes("\\")));
});

test("times the other command hooks of the settings separately", () => {
  const { status, stdout, stderr } = measure([]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^other command hooks:$/m);
  assert.match(stdout, /^ {2}holdout-guard\.mjs: median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m);
  assert.match(
    stdout,
    /^ {2}auto-land-allow\.mjs: median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m,
  );
  assert.doesNotMatch(stdout, /^ {2}ratchets\.mjs/m);
});

test("times the command hooks that run after a shell command", () => {
  const { status, stdout, stderr } = measure([]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^after-command hooks:$/m);
  assert.match(
    stdout,
    /^ {2}guard-files\.mjs \(PostToolUse\): median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m,
  );
  assert.match(
    stdout,
    /^ {2}guard-files\.mjs \(PostToolUseFailure\): median \d+\.\d\d s, worst \d+\.\d\d s, 3 runs$/m,
  );
});

test("with extra hooks, measures a copy with and without them and prints the growth", () => {
  const before = readFileSync(join(hooks, "ratchets.json"), "utf8");
  const { status, stdout, stderr, calls } = measure(["--extra-hooks", "6"]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^extra hooks: 6$/m);
  assert.match(stdout, /^growth read once: [-+]\d+\.\d\d s$/m);
  assert.match(stdout, /^growth read twice: [-+]\d+\.\d\d s$/m);
  const copies = calls.filter((call) => call.here !== hooks);
  assert.deepEqual([...new Set(copies.map((call) => call.hooks))].sort(), [3, 9]);
  assert.equal(readFileSync(join(hooks, "ratchets.json"), "utf8"), before, "the original list");
});

test("an extra hook reads its input and allows", () => {
  const { status, stderr, calls } = measure(["--extra-hooks", "2"]);
  assert.equal(status, 0, stderr);
  const verdicts = calls.flatMap((call) => call.verdicts);
  assert.ok(verdicts.length > 0, "the extras ran");
  for (const verdict of verdicts) {
    assert.equal(verdict, '0 {"permission":"allow"}');
  }
});

test("for a list of hook modules, the extra hooks are modules that read their input and allow", () => {
  const { status, stderr, calls } = measure(["--extra-hooks", "2"], {}, modules);
  assert.equal(status, 0, stderr);
  const grown = calls.filter((call) => call.hooks === 4);
  assert.ok(grown.length > 0, "the copy with extras ran");
  for (const call of grown) {
    assert.deepEqual(call.verdicts, ["module null", "module null"]);
  }
});

test("a runner that denies the harmless command fails the measurement", () => {
  const { status, stderr } = measure([], { MEASURE_TEST_DENY: "1" });
  assert.equal(status, 1);
  assert.match(stderr, /denied the harmless command/);
});

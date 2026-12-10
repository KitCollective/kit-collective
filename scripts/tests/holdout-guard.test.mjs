import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL("..", import.meta.url)), "..");
// The whole file is run again with the Hook log unwritable ("file"), with its module left out
// ("missing") and with a module whose functions throw ("throws"): no existing test may change for
// any of them (ops/01).
const LOG_MODE = process.env.KC_TEST_HOOK_LOG;
const LOGS = mkdtempSync(join(tmpdir(), "holdout-log-"));
const NOT_A_FOLDER = join(LOGS, "a-file-not-a-folder");
writeFileSync(NOT_A_FOLDER, "not a folder");
let HOOK = join(ROOT, ".claude", "hooks", "holdout-guard.mjs");
if (LOG_MODE === "missing" || LOG_MODE === "throws") {
  const copy = mkdtempSync(join(tmpdir(), "holdout-copy-"));
  mkdirSync(join(copy, ".claude", "hooks", "lib"), { recursive: true });
  for (const file of ["holdout-guard.mjs", "shell-command.mjs"]) {
    cpSync(join(ROOT, ".claude", "hooks", file), join(copy, ".claude", "hooks", file));
  }
  if (LOG_MODE === "throws") {
    writeFileSync(
      join(copy, ".claude", "hooks", "lib", "hook-log.mjs"),
      'export function record() { throw new Error("broken"); }\nexport function describe() { throw new Error("broken"); }\n',
    );
  }
  cpSync(join(ROOT, "factory.config.json"), join(copy, "factory.config.json"));
  HOOK = join(copy, ".claude", "hooks", "holdout-guard.mjs");
}
const CLI = 'node scripts/scenarios.mjs read --project "Holdout Scenarios" --milestone Fixture';

/** Feeds the hook one PreToolUse payload (or raw stdin) and returns the exit status and stderr. */
function guard(input, { raw = false, logDir } = {}) {
  const hookLog = LOG_MODE === "file" ? NOT_A_FOLDER : (logDir ?? join(LOGS, "shared"));
  const result = spawnSync(process.execPath, [HOOK], {
    encoding: "utf8",
    env: { ...process.env, KC_HOOK_LOG_DIR: hookLog },
    input: raw ? input : JSON.stringify({ hook_event_name: "PreToolUse", cwd: ROOT, ...input }),
  });
  return { status: result.status, stderr: result.stderr, stdout: result.stdout };
}

const read = (file_path, extra) =>
  guard({ tool_name: "Read", tool_input: { file_path }, ...extra });
const grep = (path, extra) =>
  guard({ tool_name: "Grep", tool_input: { pattern: "x", ...(path ? { path } : {}) }, ...extra });
const bash = (command, extra) => guard({ tool_name: "Bash", tool_input: { command }, ...extra });

const denied = (result, label) => {
  assert.equal(result.status, 2, `${label} should be denied`);
  assert.match(result.stderr, /scripts\/scenarios\.mjs/, `${label}: message names the CLI`);
};
const allowed = (result, label) => {
  assert.equal(result.status, 0, `${label} should be allowed: ${result.stderr}`);
  assert.equal(result.stderr, "", label);
};

test("Read: a path inside a Holdout clone is denied, other paths are allowed", () => {
  denied(read("/tmp/x/kit-scenarios/a.md"), "read in a clone");
  denied(read("/tmp/x/kit-scenarios"), "read of the clone dir");
  allowed(read(join(ROOT, "scripts", "scenarios.mjs")), "read of the CLI source");
  allowed(read("/tmp/x/kit-scenarios-notes.md"), "a file that only shares a prefix");
});

test("Read: a relative path resolves against cwd", () => {
  denied(read("a.md", { cwd: "/tmp/x/kit-scenarios" }), "relative path, cwd in a clone");
  denied(read("../kit-scenarios/a.md", { cwd: "/tmp/x/work" }), "relative path out to a clone");
});

test("Grep: a path or the cwd inside a clone is denied, elsewhere is allowed", () => {
  denied(grep("/tmp/x/kit-scenarios"), "grep path in a clone");
  denied(grep(undefined, { cwd: "/tmp/x/kit-scenarios" }), "grep with no path, cwd in a clone");
  allowed(grep("/tmp/x/docs"), "grep elsewhere");
  allowed(grep(undefined), "grep with no path in the repo");
});

test("Bash: gh and git commands that name the Holdout are denied", () => {
  denied(bash("gh api repos/KitCollective/kit-scenarios/contents/x"), "gh api");
  denied(bash("gh repo view KitCollective/kit-scenarios"), "gh repo view");
  denied(bash("git clone https://github.com/KitCollective/kit-scenarios.git"), "git clone");
  denied(bash("git -C /tmp/x/work fetch kit-scenarios"), "git fetch by name");
});

test("Bash: a path with a Holdout segment is denied, in any program", () => {
  denied(bash("cat ../kit-scenarios/x.md"), "cat");
  denied(bash("rg foo ~/src/kit-scenarios"), "rg");
  denied(bash("ls /tmp/x/kit-scenarios/"), "ls");
  denied(bash("ls", { cwd: "/tmp/x/kit-scenarios" }), "cwd inside a clone");
});

test("Bash: the scenarios CLI is the way in, alone", () => {
  allowed(bash(CLI), "read");
  allowed(bash(CLI.replace("read", "titles")), "titles");
  allowed(bash(`${CLI} --dir /tmp/kit-scenarios`), "read with --dir at a clone");
  denied(bash(`${CLI} && cat /tmp/kit-scenarios/x.md`), "CLI chained with a cat");
  denied(bash(`${CLI}; cat /tmp/kit-scenarios/x.md`), "CLI then cat");
  denied(bash(`${CLI} | cat /tmp/kit-scenarios/x.md`), "CLI piped");
  denied(bash(`${CLI} $(cat /tmp/kit-scenarios/x.md)`), "CLI with a substitution");
});

test("Bash: ordinary commands and a bare word are allowed, so the repo can grep its own docs", () => {
  allowed(bash("ls"), "ls");
  allowed(bash("rg kit-scenarios docs/"), "rg of the bare word");
  allowed(bash("git status"), "git status");
});

test("a payload the hook cannot read is denied (fail closed)", () => {
  denied(guard("not json", { raw: true }), "garbage stdin");
  denied(guard("", { raw: true }), "empty stdin");
});

test("a tool the guard does not watch is allowed", () => {
  allowed(guard({ tool_name: "Glob", tool_input: { pattern: "*.md" } }), "Glob");
});

test(".claude/settings.json registers the guard for Read, Grep and every shell next to the ratchet", () => {
  const settings = JSON.parse(readFileSync(join(ROOT, ".claude", "settings.json"), "utf8"));
  const entries = settings.hooks.PreToolUse;
  const commandsOf = (entry) => entry.hooks.map((h) => h.command);
  const ratchet = entries.find((e) =>
    commandsOf(e).some((c) => c.includes(".claude/hooks/ratchets.mjs")),
  );
  assert.ok(ratchet, "ratchets entry is still registered");
  assert.equal(ratchet.matcher, "Bash|PowerShell|Monitor");
  const entry = entries.find((e) => commandsOf(e).some((c) => c.includes("holdout-guard.mjs")));
  assert.ok(entry, "holdout-guard entry is registered");
  const matcher = new RegExp(`^(?:${entry.matcher})$`);
  for (const tool of ["Read", "Grep", "Bash", "PowerShell", "Monitor"]) {
    assert.ok(matcher.test(tool), `matcher covers ${tool}`);
  }
});

/** A temp folder holding a real `kit-scenarios` directory, as a clone's parent would. */
function cloneParent() {
  const parent = mkdtempSync(join(tmpdir(), "holdout-parent-"));
  mkdirSync(join(parent, "kit-scenarios"));
  mkdirSync(join(parent, "kit-scenarios.git"));
  return parent;
}

test("Bash: a bare word that is an existing Holdout directory in cwd is denied", () => {
  const cwd = cloneParent();
  denied(bash("cd kit-scenarios && cat a.md", { cwd }), "cd then cat");
  denied(bash("rg Collection kit-scenarios", { cwd }), "rg of the bare dir");
  denied(bash("ls kit-scenarios", { cwd }), "ls of the bare dir");
  denied(bash("ls kit-scenarios.git", { cwd }), "the .git form");
  denied(bash('ls "Kit-Scenarios"', { cwd }), "quoted, other case");
  denied(bash("rg x --path=kit-scenarios", { cwd }), "flag=value");
});

test("Bash: cd into the Holdout name is denied even when the directory is not there yet", () => {
  denied(bash("cd kit-scenarios", { cwd: ROOT }), "cd by name");
  denied(bash("cd ../kit-scenarios", { cwd: ROOT }), "cd by path");
});

test("Bash: a bare word with no such directory stays allowed", () => {
  allowed(bash("rg kit-scenarios docs/", { cwd: ROOT }), "rg of the word, no dir");
});

test("Bash: process substitution cannot smuggle a Holdout path past the CLI, and redirections carry no Holdout path", () => {
  const cli = "node scripts/scenarios.mjs titles --project a --milestone b";
  denied(bash(`${cli} >(cat /tmp/x/kit-scenarios/a.md)`), "output substitution");
  denied(bash(`${cli} <(cat /tmp/x/kit-scenarios/a.md)`), "input substitution");
  denied(bash("cat </tmp/x/kit-scenarios/a.md"), "input redirection");
  denied(bash("cat <<< /tmp/x/kit-scenarios/a.md"), "here-string");
  denied(bash("cp a.md >/tmp/x/kit-scenarios/a.md"), "output redirection");
  denied(bash("(cat /tmp/x/kit-scenarios/a.md)"), "subshell");
});

test("the Holdout name is compared case-insensitively", () => {
  denied(read("/tmp/x/Kit-Scenarios/a.md"), "read");
  denied(grep("/tmp/x/KIT-SCENARIOS"), "grep");
  denied(bash("cat /tmp/x/Kit-Scenarios/a.md"), "bash path");
  denied(bash("gh repo view KitCollective/Kit-Scenarios"), "gh");
});

const powershell = (command, extra) =>
  guard({ tool_name: "PowerShell", tool_input: { command }, ...extra });

test("Windows paths: Read, Grep and Bash into a Holdout clone are denied", () => {
  denied(read("C:\\x\\kit-scenarios\\a.md"), "read");
  denied(read("..\\kit-scenarios\\a.md", { cwd: "C:\\x\\work" }), "relative read");
  denied(read("a.md", { cwd: "C:\\x\\kit-scenarios" }), "read from inside a clone");
  denied(grep("C:\\x\\kit-scenarios"), "grep path");
  denied(
    guard({ tool_name: "Grep", tool_input: { pattern: "x", glob: "**/kit-scenarios/**" } }),
    "grep glob",
  );
  denied(bash("cat 'C:\\x\\kit-scenarios\\a.md'"), "bash, quoted Windows path");
  allowed(read("C:\\x\\kit-scenarios-notes.md"), "a file that only shares a prefix");
});

test("PowerShell: commands that reach the Holdout are denied", () => {
  denied(powershell("Get-Content C:\\x\\kit-scenarios\\a.md"), "Get-Content");
  denied(powershell("gc ..\\kit-scenarios\\a.md"), "alias");
  denied(powershell("GH.EXE repo view KitCollective/kit-scenarios"), "gh");
  denied(powershell("& git.exe clone https://github.com/KitCollective/kit-scenarios.git"), "git");
  denied(powershell("Get-ChildItem", { cwd: "C:\\x\\kit-scenarios" }), "cwd inside a clone");
  const cwd = cloneParent();
  denied(powershell("Set-Location kit-scenarios", { cwd }), "Set-Location");
  denied(powershell("Get-ChildItem -Path:kit-scenarios", { cwd }), "colon parameter");
  denied(powershell("Get-ChildItem docs,kit-scenarios", { cwd }), "comma list");
  denied(powershell("1 | % { gc kit-scenarios }", { cwd }), "script block");
});

test("PowerShell: a named Set-Location into the Holdout is denied", () => {
  denied(
    powershell("Set-Location ..; Set-Location -Path kit-scenarios; Get-Content a.md"),
    "-Path",
  );
  denied(powershell("Push-Location -LiteralPath kit-scenarios; Get-Content a.md"), "-LiteralPath");
  denied(powershell("Set-Location ..; sl -Path:kit-scenarios"), "-Path:");
  denied(powershell("Get-Content ..\\kit-scenarios.\\a.md"), "a trailing dot Windows drops");
});

test("PowerShell: the Scenario CLI may be written with backslashes", () => {
  const cli = "node scripts\\scenarios.mjs read --project a --milestone b";
  allowed(powershell(`${cli} --dir C:\\temp\\kit-scenarios`), "backslashes");
  denied(powershell(`${cli}; gc C:\\temp\\kit-scenarios\\a.md`), "chained");
});

test("PowerShell: the Scenario CLI exception does not carry an expression", () => {
  const cli = "node scripts/scenarios.mjs titles --project a --milestone";
  const file = "C:\\x\\kit-scenarios\\a.md";
  denied(powershell(`${cli} (gc ${file})`), "parentheses");
  denied(powershell(`${cli} $(gc ${file})`), "subexpression");
  denied(powershell(`${cli} @(gc ${file})`), "array");
  denied(powershell(`${cli} b\rgc ${file}`), "carriage return");
  denied(powershell(`${cli} b; gc ${file}`), "second statement");
  allowed(powershell(CLI), "the CLI alone");
  allowed(powershell(`${CLI} --dir C:\\temp\\kit-scenarios`), "--dir at a clone");
});

test("PowerShell and Monitor: ordinary calls are allowed", () => {
  allowed(powershell("Get-ChildItem -Force"), "listing");
  allowed(powershell("rg kit-scenarios docs/"), "the bare word");
  allowed(
    guard({ tool_name: "Monitor", tool_input: { ws: { url: "wss://example.test" } } }),
    "no command",
  );
  denied(
    guard({ tool_name: "Monitor", tool_input: { command: "tail -f ../kit-scenarios/a.md" } }),
    "Monitor",
  );
});

// The Hook log (ops/01, seam 2): one line per call, whatever the verdict.
const skip = LOG_MODE !== undefined;

/** A folder of its own for one test's Hook log, and what the guard wrote there. */
function logged() {
  const logDir = mkdtempSync(join(LOGS, "case-"));
  const lines = () =>
    existsSync(logDir)
      ? readdirSync(logDir)
          .flatMap((day) => readFileSync(join(logDir, day), "utf8").split("\n"))
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  return { logDir, lines };
}

test("Hook log: an allowed and a denied call each write their line", { skip }, () => {
  const { logDir, lines } = logged();
  const cwd = ROOT;
  const ok = guard(
    { tool_name: "Read", cwd, session_id: "s9", tool_input: { file_path: "docs/a.md" } },
    { logDir },
  );
  const no = guard(
    {
      tool_name: "Bash",
      cwd,
      session_id: "s9",
      tool_input: { command: "cat ../kit-scenarios/x.md" },
    },
    { logDir },
  );
  assert.equal(ok.status, 0);
  assert.equal(no.status, 2);
  const [allow, deny, ...rest] = lines();
  assert.equal(rest.length, 0);
  assert.deepEqual(
    [allow.verdict, allow.tool, allow.command, allow.reason],
    ["allow", "Read", "docs/a.md", ""],
  );
  assert.deepEqual(
    [deny.verdict, deny.tool, deny.command],
    ["deny", "Bash", "cat ../kit-scenarios/x.md"],
  );
  assert.match(deny.reason, /^A path inside the Holdout \(kit-scenarios\) is denied: /);
  assert.ok(!deny.reason.includes("\n"), "the first line only");
  for (const line of [allow, deny]) {
    assert.equal(line.hook, "holdout-guard.mjs");
    assert.equal(line.event, "PreToolUse");
    assert.equal(line.session, "s9");
    assert.equal(line.reading, "");
    assert.equal(typeof line.ms, "number");
  }
});

test("Hook log: Grep writes its pattern and path, and a tool the guard does not watch is an allow", {
  skip,
}, () => {
  const { logDir, lines } = logged();
  guard({ tool_name: "Grep", tool_input: { pattern: "needle", path: "docs" } }, { logDir });
  guard({ tool_name: "Glob", tool_input: { pattern: "*.md" } }, { logDir });
  const [grepLine, globLine, ...rest] = lines();
  assert.equal(rest.length, 0);
  assert.deepEqual(
    [grepLine.tool, grepLine.command, grepLine.verdict],
    ["Grep", "needle docs", "allow"],
  );
  assert.deepEqual([globLine.tool, globLine.command, globLine.verdict], ["Glob", "", "allow"]);
});

test("Hook log: an error inside the guard writes no-verdict and the guard answers as before", {
  skip,
}, () => {
  for (const [label, input] of [
    ["not json", "not json"],
    ["not an object", "null"],
  ]) {
    const { logDir, lines } = logged();
    const result = guard(input, { raw: true, logDir });
    assert.equal(result.status, 2, label);
    assert.match(result.stderr, /^Holdout guard could not read its input: /);
    const [line, ...rest] = lines();
    assert.equal(rest.length, 0, label);
    assert.equal(line.verdict, "no-verdict", label);
    assert.equal(line.hook, "holdout-guard.mjs");
    assert.match(line.reason, /^Holdout guard could not read its input: /);
    assert.equal(typeof line.ms, "number");
  }
});

// Run again with the Hook log unwritable and with its module left out: every test of this file
// holds unchanged, so a log that cannot be written never changes a verdict.
if (LOG_MODE === undefined) {
  const modes = { file: "folder a file", missing: "module left out", throws: "module throwing" };
  for (const [mode, name] of Object.entries(modes)) {
    test(`every test of this file holds again with the Hook log ${name}`, async () => {
      const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
      const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
        env: { ...env, KC_TEST_HOOK_LOG: mode },
        encoding: "utf8",
        maxBuffer: 64 * 2 ** 20,
      });
      const failed = `${run.stdout}`.split("\n").filter((line) => /^\s*not ok/.test(line));
      assert.equal(run.status, 0, failed.join("\n"));
    });
  }
}

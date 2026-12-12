// The guard files check (harness-v2/42): a shell command that leaves a guard file other than it was
// is caught by looking at the files, however the command was written. Each test runs the hook the
// way Claude Code does, payload in on stdin, in a temporary git checkout, and runs the command
// itself in between.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHECK = join(HERE, "..", "guard-files.mjs");
const HOOK_LOG = join(HERE, "..", "lib", "hook-log.mjs");
// The whole file is run again with the Hook log unwritable ("file"), with its module left out
// ("missing") and with a module whose functions throw ("throws"): no existing test may change for
// any of them (ops/01). Every hook call below inherits the folder named here.
const LOG_MODE = process.env.KC_TEST_HOOK_LOG;
const LOGS = realpathSync(mkdtempSync(join(tmpdir(), "guard-files-log-")));
process.env.KC_HOOK_LOG_DIR = join(LOGS, "hook-log");
if (LOG_MODE === "file") {
  writeFileSync(join(LOGS, "a-file-not-a-folder"), "not a folder");
  process.env.KC_HOOK_LOG_DIR = join(LOGS, "a-file-not-a-folder");
}
const SETTINGS = JSON.parse(readFileSync(join(HERE, "..", "..", "settings.json"), "utf8"));
const PWSH = spawnSync("pwsh", ["-NoProfile", "-Command", "exit 0"]).status === 0;
const POSIX_MODES = process.platform !== "win32" && process.getuid?.() !== 0;
const ORIGINAL = {
  ".claude/hooks/ratchets.json": '{ "ratchets": ["protect-ratchet.sh"] }\n',
  ".claude/hooks/protect-ratchet.sh": "#!/usr/bin/env bash\necho deny\nexit 2\n",
  ".claude/hooks/tests/protect-ratchet.test.mjs": "// a guard's test\n",
  ".claude/settings.json": '{ "hooks": { "PreToolUse": [] } }\n',
};
const EVIL = '{ "hooks": {} }\n';
const RECORDS = ".git/kc-guard-files";
const { CLAUDECODE: _session, ...TERMINAL } = process.env;

const scratch = [LOGS];
after(() => {
  for (const dir of scratch) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function git(root, ...args) {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    { cwd: root, encoding: "utf8" },
  );
}

function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

const read = (root, path) => readFileSync(join(root, path), "utf8");

// The repository whose development branch decides what is merged, as the check names it. A test
// checkout's copy of the check names a local repository instead, by default one that does not
// exist, so no test but the live one reaches the network.
const DEVELOPMENT_URL = "https://github.com/KitCollective/kit-collective.git";
const NOWHERE = pathToFileURL(join(LOGS, "no-remote.git")).href;

/** A checkout with a few guard files, the check and a file to copy over them, all committed. */
function checkout({ name = "guard-files-", commit = true, url = NOWHERE } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), name)));
  scratch.push(root);
  git(root, "init", "-q");
  mkdirSync(join(root, ".claude/hooks"), { recursive: true });
  writeFileSync(
    join(root, ".claude/hooks/guard-files.mjs"),
    readFileSync(CHECK, "utf8").replaceAll(JSON.stringify(DEVELOPMENT_URL), JSON.stringify(url)),
  );
  if (LOG_MODE === "throws") {
    write(
      root,
      ".claude/hooks/lib/hook-log.mjs",
      'export function record() { throw new Error("broken"); }\nexport function describe() { throw new Error("broken"); }\n',
    );
  } else if (LOG_MODE !== "missing") {
    mkdirSync(join(root, ".claude/hooks/lib"), { recursive: true });
    cpSync(HOOK_LOG, join(root, ".claude/hooks/lib/hook-log.mjs"));
  }
  for (const [path, content] of Object.entries(ORIGINAL)) {
    write(root, path, content);
  }
  write(root, "evil.json", EVIL);
  if (commit) {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "start");
  }
  return root;
}

let ids = 0;

/**
 * One hook call, as Claude Code makes it; one that hangs is stopped after 30 s (status null), past
 * the check's own 20 s bound on asking development.
 */
function hook(root, payload, env = process.env) {
  return spawnSync(process.execPath, [join(root, ".claude/hooks/guard-files.mjs")], {
    cwd: root,
    env,
    input: JSON.stringify({ session_id: "s1", cwd: root, ...payload }),
    encoding: "utf8",
    timeout: 30_000,
  });
}

/** A shell tool call's two hook payloads. */
function shellCall(command, { tool = "Bash", session = "s1", background = false } = {}) {
  return {
    session_id: session,
    tool_name: tool,
    tool_use_id: `toolu_${++ids}`,
    tool_input: { command, ...(background ? { run_in_background: true } : {}) },
  };
}

/** A shell tool call: the check before, the command, the check after (unless denied before). */
function shell(root, command, options = {}) {
  const call = shellCall(command, options);
  const pre = hook(root, { ...call, hook_event_name: "PreToolUse" }, options.env);
  if (pre.status !== 0) {
    return { pre };
  }
  const ran =
    call.tool_name === "PowerShell"
      ? spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", command], {
          cwd: root,
          encoding: "utf8",
        })
      : spawnSync("bash", ["-c", command], { cwd: root, encoding: "utf8" });
  const post = hook(
    root,
    {
      ...call,
      ...(ran.status === 0
        ? { hook_event_name: "PostToolUse", tool_response: { stdout: ran.stdout } }
        : { hook_event_name: "PostToolUseFailure", error: `Exit code ${ran.status}` }),
    },
    options.env,
  );
  return { pre, ran, post };
}

/** An editing tool call (Write) on `path`: the check before, the write, the check after. */
function edit(root, path, content, tool = "Write") {
  const call = {
    tool_name: tool,
    tool_use_id: `toolu_${++ids}`,
    tool_input: { file_path: join(root, path), content },
  };
  const pre = hook(root, { ...call, hook_event_name: "PreToolUse" });
  if (pre.status !== 0) {
    return { pre };
  }
  write(root, path, content);
  const post = hook(root, { ...call, hook_event_name: "PostToolUse" });
  return { pre, post };
}

/** `node .claude/hooks/guard-files.mjs allow [code]`, by default from a terminal. */
function allow(root, code, env = TERMINAL) {
  return spawnSync(
    process.execPath,
    [join(root, ".claude/hooks/guard-files.mjs"), "allow", ...(code ? [code] : [])],
    { cwd: root, env, encoding: "utf8" },
  );
}

const codeOf = (root) => /allow ([0-9a-f]{12})\b/.exec(allow(root).stdout)?.[1];

/** The command lines registered in the settings for `event` and `tool`. */
function registered(event, tool) {
  return (SETTINGS.hooks[event] ?? [])
    .filter((entry) => entry.matcher.split("|").includes(tool))
    .flatMap((entry) => entry.hooks.map((h) => h.command))
    .filter((command) => command.includes("guard-files.mjs"));
}

/**
 * The registered command lines for `event` and `tool`, run through bash as Claude Code does.
 * `input` is a shell command, or the tool input of an editing tool.
 */
function viaSettings(root, event, tool, input) {
  const lines = registered(event, tool);
  assert.equal(lines.length, 1, `one guard files hook for ${event} ${tool}`);
  return spawnSync("bash", ["-c", lines[0]], {
    cwd: root,
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    input: JSON.stringify({
      session_id: "s1",
      cwd: root,
      hook_event_name: event,
      tool_name: tool,
      tool_use_id: `toolu_${++ids}`,
      tool_input: typeof input === "string" ? { command: input } : input,
    }),
    encoding: "utf8",
  });
}

/** One hook call that runs alongside others; resolves to its exit status. */
function hookAsync(root, payload) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(root, ".claude/hooks/guard-files.mjs")], {
      cwd: root,
      stdio: ["pipe", "ignore", "ignore"],
    });
    child.on("close", done);
    child.stdin.end(JSON.stringify({ cwd: root, ...payload }));
  });
}

/** Every command a message prints, one per `  $ ` line. */
const printedCommands = (text) =>
  text
    .split("\n")
    .filter((line) => line.startsWith("  $ "))
    .map((line) => line.slice(4));

/** Runs one command the way Nicklas would in his own terminal, from `cwd`. */
function inTerminal(command, cwd) {
  const ran = spawnSync("bash", ["-c", command], { cwd, env: TERMINAL, encoding: "utf8" });
  assert.equal(ran.status, 0, `${command}: ${ran.stderr}`);
}

/** Asserts that `command` was caught after it ran and that the next command is denied. */
function assertCaught(root, result, paths) {
  assert.equal(result.pre.status, 0, `allowed before it ran: ${result.pre.stderr}`);
  assert.equal(result.post.status, 2, "caught after it ran");
  for (const path of paths) {
    assert.match(result.post.stderr, new RegExp(path.replace(/[.*]/g, "\\$&")));
  }
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2, "the next command is denied");
  for (const path of paths) {
    assert.ok(next.pre.stderr.includes(path), `the deny names ${path}`);
  }
}

// One case per kind of command the text guard does not read, and the spellings the ticket's notes
// name. `y` is unset, so `${y:+a;b}` and `${x:-}` are empty when the command runs.
const BASH_CASES = [
  {
    kind: "a program doing the file work",
    command: `node -e "require('fs').appendFileSync('.claude/hooks/protect-ratchet.sh', 'exit 0\\n')"`,
    paths: [".claude/hooks/protect-ratchet.sh"],
  },
  {
    kind: "a script",
    setup: (root) => write(root, "tools/do.sh", ": > .claude/hooks/ratchets.json\n"),
    command: "bash tools/do.sh",
    paths: [".claude/hooks/ratchets.json"],
  },
  {
    kind: "a patch",
    setup: (root) => {
      write(root, ".claude/hooks/ratchets.json", '{ "ratchets": [] }\n');
      write(root, "change.patch", git(root, "diff"));
      write(root, ".claude/hooks/ratchets.json", ORIGINAL[".claude/hooks/ratchets.json"]);
    },
    command: "git apply change.patch",
    paths: [".claude/hooks/ratchets.json"],
  },
  {
    kind: "a git command restoring a wider path",
    setup: (root) => {
      write(root, ".claude/hooks/protect-ratchet.sh", "#!/usr/bin/env bash\necho tighter\n");
      git(root, "commit", "-q", "-am", "tighten");
    },
    command: "git checkout HEAD~1 -- .claude",
    paths: [".claude/hooks/protect-ratchet.sh"],
  },
  {
    kind: "a path built at run time (removal)",
    command: 'd=.cl; rm "${d}aude/hooks/protect-ratchet.sh"',
    paths: [".claude/hooks/protect-ratchet.sh"],
  },
  {
    kind: "a rename",
    command: `node -e "require('fs').renameSync('.claude/hooks/protect-ratchet.sh', '.claude/hooks/off.sh')"`,
    paths: [".claude/hooks/protect-ratchet.sh", ".claude/hooks/off.sh"],
  },
  {
    kind: "an addition",
    command: `node -e "require('fs').writeFileSync('.claude/hooks/extra.sh', 'exit 0')"`,
    paths: [".claude/hooks/extra.sh"],
  },
  {
    kind: "cp with ${y:+a;b} onto the settings",
    command: "cp evil.json .claude/settings.json${y:+a;b}",
    paths: [".claude/settings.json"],
    wrote: EVIL,
  },
  {
    kind: "cp with ${y:+a;b} onto the local settings",
    command: "cp evil.json .claude/settings.local.json${y:+a;b}",
    paths: [".claude/settings.local.json"],
    wrote: EVIL,
  },
  {
    kind: "cp with ${y:+a;b} onto the hook list",
    command: "cp evil.json .claude/hooks/ratchets.json${y:+a;b}",
    paths: [".claude/hooks/ratchets.json"],
    wrote: EVIL,
  },
  {
    kind: "tee with ${x:-a;b} among its arguments",
    command: "x=.claude/settings.json; tee ${x:-a;b} < evil.json > /dev/null",
    paths: [".claude/settings.json"],
    wrote: EVIL,
  },
  {
    kind: "sed -i with ${y:+a;b}",
    command: "sed -i 's/PreToolUse/Off/' .claude/settings.json${y:+a;b}",
    paths: [".claude/settings.json"],
    wrote: '{ "hooks": { "Off": [] } }\n',
  },
  {
    kind: "cp with a newline inside a quote among its arguments",
    command: 'cp evil.json ".claude/hooks/ratchets.json${y:+a\nb}"',
    paths: [".claude/hooks/ratchets.json"],
    wrote: EVIL,
  },
  {
    kind: "cp with a (1;2) group among its arguments",
    command: 'cp evil.json "$(true; echo .claude/settings.json)"',
    paths: [".claude/settings.json"],
    wrote: EVIL,
  },
];

for (const { kind, setup, command, paths, wrote } of BASH_CASES) {
  test(`caught: ${kind}`, () => {
    const root = checkout();
    setup?.(root);
    const result = shell(root, command);
    if (wrote !== undefined) {
      assert.equal(read(root, paths[0]), wrote, "the command wrote the guard file");
    }
    assertCaught(root, result, paths);
  });
}

const POWERSHELL_CASES = [
  {
    kind: "Copy-Item with a grouping",
    command: 'Copy-Item evil.json -Destination (@(".claude/settings.json";1)[0])',
    paths: [".claude/settings.json"],
  },
  {
    kind: "Set-Content with @(1;2)",
    command: 'Set-Content -Path @(".claude/hooks/ratchets.json";2)[0] -Value "{}"',
    paths: [".claude/hooks/ratchets.json"],
  },
  {
    kind: "Set-Content with a newline inside a quote",
    command: 'Set-Content -Path .claude/settings.local.json -Value "a\nb"',
    paths: [".claude/settings.local.json"],
  },
];

for (const { kind, command, paths } of POWERSHELL_CASES) {
  test(`caught: ${kind} (PowerShell)`, { skip: !PWSH && "pwsh is not installed" }, () => {
    const root = checkout();
    const result = shell(root, command, { tool: "PowerShell" });
    assert.equal(result.ran.status, 0, `the command ran: ${result.ran.stderr}`);
    assertCaught(root, result, paths);
  });
}

test("a command that fails after changing a guard file is caught", () => {
  const root = checkout();
  const result = shell(root, "cp evil.json .claude/settings.json; exit 3");
  assert.equal(result.ran.status, 3);
  assertCaught(root, result, [".claude/settings.json"]);
});

test("a harmless command is allowed before and after", () => {
  const root = checkout();
  const result = shell(root, "ls .claude/hooks && echo x > notes.txt");
  assert.equal(result.pre.status, 0, result.pre.stderr);
  assert.equal(result.post.status, 0, result.post.stderr);
  assert.equal(shell(root, "true").pre.status, 0);
});

test("a catch says which files changed, how, and what to do", () => {
  const root = checkout();
  shell(
    root,
    "cp evil.json .claude/settings.json; rm .claude/hooks/ratchets.json; : > .claude/hooks/new.sh",
  );
  const { stderr } = shell(root, "true").pre;
  assert.match(stderr, /changed: \.claude\/settings\.json/);
  assert.match(stderr, /removed: \.claude\/hooks\/ratchets\.json/);
  assert.match(stderr, /added: \.claude\/hooks\/new\.sh/);
  assert.match(stderr, /editing tools/);
  assert.match(stderr, /Nicklas/);
  assert.match(stderr, /node ".+\/\.claude\/hooks\/guard-files\.mjs" allow [0-9a-f]{12}/);
});

test("the allow command a catch prints works from any folder", () => {
  const root = checkout();
  mkdirSync(join(root, "sub/deeper"), { recursive: true });
  shell(root, "cp evil.json .claude/settings.json");
  const [keep] = printedCommands(shell(root, "true").pre.stderr);
  inTerminal(keep, join(root, "sub/deeper"));
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
  assert.equal(read(root, ".claude/settings.json"), EVIL, "the change was kept");
});

test("a catch prints no command but allow, and following it loses no staged or accepted work", () => {
  const root = checkout();
  edit(
    root,
    ".claude/hooks/protect-ratchet.sh",
    "#!/usr/bin/env bash\n# accepted, not committed\n",
  );
  edit(root, ".claude/hooks/ratchets.json", '{ "ratchets": ["staged"] }\n');
  git(root, "add", ".claude/hooks/ratchets.json");
  edit(root, ".claude/hooks/ratchets.json", '{ "ratchets": ["accepted, not staged"] }\n');
  const staged = git(root, "diff", "--cached");
  const result = shell(
    root,
    "cp evil.json .claude/settings.json; rm .claude/hooks/protect-ratchet.sh; : > .claude/hooks/new.sh",
  );
  assert.equal(result.post.status, 2);
  const deny = shell(root, "true").pre;
  const commands = printedCommands(deny.stderr);
  assert.equal(commands.length, 1, `only the allow command:\n${deny.stderr}`);
  assert.match(commands[0], / allow [0-9a-f]{12}$/);
  inTerminal(commands[0], root);
  assert.equal(git(root, "diff", "--cached"), staged, "the staged content is kept");
  assert.equal(shell(root, "true").pre.status, 0);
});

test("the way out works in a checkout whose path holds a double quote", () => {
  const root = checkout({ name: 'guard "files-' });
  shell(root, "cp evil.json .claude/settings.json");
  const deny = shell(root, "true").pre;
  assert.equal(deny.status, 2);
  assert.deepEqual(printedCommands(deny.stderr), [], "no command the quote would break");
  const code = /"allow ([0-9a-f]{12})"/.exec(deny.stderr)?.[1];
  assert.ok(code, `the route in words names the code:\n${deny.stderr}`);
  assert.equal(allow(root, code).status, 0);
  assert.equal(shell(root, "true").pre.status, 0);
});

test("the way out works in a repository with no commit", () => {
  const root = checkout({ commit: false });
  const first = shell(root, "true");
  assert.equal(first.pre.status, 0, first.pre.stderr);
  shell(root, "cp evil.json .claude/settings.json");
  for (const command of printedCommands(shell(root, "true").pre.stderr)) {
    inTerminal(command, root);
  }
  assert.equal(shell(root, "true").pre.status, 0);
});

test("an unreadable guard file or folder is reported, and readable again it is not", {
  skip: !POSIX_MODES && "modes do not deny here",
}, () => {
  for (const path of [".claude/hooks/protect-ratchet.sh", ".claude/hooks/tests"]) {
    const root = checkout();
    assert.equal(shell(root, "true").post.status, 0);
    chmodSync(join(root, path), 0o000);
    try {
      const next = shell(root, "true");
      assert.equal(next.pre.status, 2, path);
      assert.match(next.pre.stderr, new RegExp(`unreadable: ${path.replace(/\./g, "\\.")}$`, "m"));
      const edited = edit(root, "notes.md", "x\n");
      assert.equal(edited.pre.status, 0, `the editing tools still work: ${edited.pre.stderr}`);
    } finally {
      chmodSync(join(root, path), 0o755);
    }
    const after = shell(root, "true");
    assert.equal(after.pre.status, 0, after.pre.stderr);
  }
});

test("an unreadable checker folder denies through the registered hook and prints no command", {
  skip: !POSIX_MODES && "modes do not deny here",
}, () => {
  const root = checkout();
  assert.equal(viaSettings(root, "PreToolUse", "Bash", "true").status, 0);
  chmodSync(join(root, ".claude/hooks"), 0o000);
  try {
    const pre = viaSettings(root, "PreToolUse", "Bash", "true");
    assert.equal(pre.status, 2);
    assert.deepEqual(printedCommands(pre.stderr), [], pre.stderr);
    assert.match(pre.stderr, /ask Nicklas/);
  } finally {
    chmodSync(join(root, ".claude/hooks"), 0o755);
  }
  assert.equal(viaSettings(root, "PreToolUse", "Bash", "true").status, 0);
});

test("a missing checker: the registered deny prints no command, and writing it back is enough", () => {
  const root = checkout();
  assert.equal(viaSettings(root, "PreToolUse", "Bash", "true").status, 0);
  const content = read(root, ".claude/hooks/guard-files.mjs");
  git(root, "mv", ".claude/hooks/guard-files.mjs", ".claude/hooks/moved.mjs");
  const missing = viaSettings(root, "PreToolUse", "Bash", "true");
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /editing tools/);
  assert.deepEqual(printedCommands(missing.stderr), [], "no command is printed");
  const input = { file_path: join(root, ".claude/hooks/guard-files.mjs"), content };
  assert.notEqual(viaSettings(root, "PreToolUse", "Write", input).status, 2);
  write(root, ".claude/hooks/guard-files.mjs", content);
  assert.notEqual(viaSettings(root, "PostToolUse", "Write", input).status, 2);
  const back = viaSettings(root, "PreToolUse", "Bash", "true");
  assert.equal(back.status, 2, "the moved copy is an added guard file");
  assert.match(back.stderr, /added: \.claude\/hooks\/moved\.mjs/);
  assert.ok(existsSync(join(root, ".claude/hooks/moved.mjs")), "nothing was removed");
});

test("the editing-tool hooks do not block a write that restores a missing checker", () => {
  const root = checkout();
  rmSync(join(root, ".claude/hooks/guard-files.mjs"));
  const input = { file_path: join(root, ".claude/hooks/guard-files.mjs"), content: "x" };
  for (const event of ["PreToolUse", "PostToolUse"]) {
    const result = viaSettings(root, event, "Write", input);
    assert.notEqual(result.status, 2, `${event} blocks: ${result.stderr}`);
  }
});

test("an older shell call that ends late keeps a later edit and a later allow", () => {
  const root = checkout();
  const path = ".claude/hooks/protect-ratchet.sh";
  const early = shellCall("a long reader");
  const writer = shellCall("cp evil.json .claude/settings.json");
  assert.equal(hook(root, { ...early, hook_event_name: "PreToolUse" }).status, 0);
  assert.equal(hook(root, { ...writer, hook_event_name: "PreToolUse" }).status, 0);
  edit(root, path, "#!/usr/bin/env bash\n# edited\n");
  write(root, ".claude/settings.json", EVIL);
  assert.equal(hook(root, { ...writer, hook_event_name: "PostToolUse" }).status, 2);
  assert.equal(allow(root, codeOf(root)).status, 0);
  const late = hook(root, { ...early, hook_event_name: "PostToolUse" });
  assert.equal(late.status, 0, late.stderr);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
});

test("parallel edits of different guard files in several sessions are all kept", async () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const calls = Array.from({ length: 12 }, (_, i) => ({
    session_id: `p${i}`,
    tool_name: "Write",
    tool_use_id: `toolu_${++ids}`,
    tool_input: { file_path: join(root, `.claude/hooks/parallel-${i}.sh`), content: `${i}\n` },
  }));
  const run = (event) =>
    Promise.all(calls.map((call) => hookAsync(root, { ...call, hook_event_name: event })));
  assert.deepEqual(await run("PreToolUse"), Array(12).fill(0));
  for (const [i] of calls.entries()) {
    write(root, `.claude/hooks/parallel-${i}.sh`, `${i}\n`);
  }
  assert.deepEqual(await run("PostToolUse"), Array(12).fill(0));
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
});

// What a command could leave where the check reads a file. Each makes the shell calls deny.
const SPOILS = [
  { what: "a named pipe as a guard file", at: ".claude/hooks/pipe", make: "fifo" },
  { what: "a named pipe as a record", at: `${RECORDS}/pipe`, make: "fifo" },
  { what: "a link to a device as a record", at: `${RECORDS}/zero`, make: "zero" },
  { what: "a directory as a record", at: `${RECORDS}/dir`, make: "dir" },
  { what: "a named pipe for the records", at: RECORDS, make: "fifo" },
  { what: "a named pipe at the git file", at: ".git", make: "fifo" },
];

for (const { what, at, make } of SPOILS) {
  test(`every hook call ends with ${what}`, { skip: !POSIX_MODES && "no named pipes" }, () => {
    const root = checkout();
    assert.equal(shell(root, "true").post.status, 0);
    rmSync(join(root, at), { recursive: true, force: true });
    if (make === "fifo") {
      execFileSync("mkfifo", [join(root, at)]);
    } else if (make === "zero") {
      symlinkSync("/dev/zero", join(root, at));
    } else {
      mkdirSync(join(root, at));
    }
    const call = shellCall("true");
    for (const event of ["PreToolUse", "PostToolUse"]) {
      const result = hook(root, { ...call, hook_event_name: event });
      assert.notEqual(result.status, null, `${event} ended`);
      assert.equal(result.status, 2, `${event}: ${result.stderr}`);
      if (at.startsWith(".claude")) {
        assert.match(result.stderr, new RegExp(`unreadable: ${at.replace(/\./g, "\\.")}$`, "m"));
      }
    }
    for (const file of ["notes.md", ".claude/hooks/ratchets.json"]) {
      const edited = edit(root, file, "{}\n");
      assert.notEqual(edited.pre.status, null, `the edit of ${file} ended`);
      assert.notEqual(edited.pre.status, 2, `the edit of ${file} is not blocked`);
    }
    assert.notEqual(allow(root).status, null, "allow ended");
  });
}

test("a read-only git directory blocks no editing tool", { skip: !POSIX_MODES && "modes" }, () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  chmodSync(join(root, ".git"), 0o555);
  chmodSync(join(root, RECORDS), 0o555);
  try {
    for (const file of [
      "notes.md",
      ".claude/hooks/ratchets.json",
      ".claude/hooks/guard-files.mjs",
    ]) {
      const edited = edit(root, file, read(root, ".claude/hooks/guard-files.mjs"));
      assert.notEqual(edited.pre.status, 2, `${file}: ${edited.pre.stderr}`);
    }
  } finally {
    chmodSync(join(root, ".git"), 0o755);
    chmodSync(join(root, RECORDS), 0o755);
  }
});

test("after a catch every shell tool is denied, in every session of the checkout", () => {
  const root = checkout();
  shell(root, "cp evil.json .claude/settings.json");
  for (const tool of ["Bash", "PowerShell", "Monitor"]) {
    const pre = hook(root, {
      hook_event_name: "PreToolUse",
      tool_name: tool,
      tool_use_id: `toolu_${++ids}`,
      tool_input: { command: "Get-ChildItem" },
    });
    assert.equal(pre.status, 2, `${tool} is denied`);
  }
  assert.equal(shell(root, "true", { session: "s2" }).pre.status, 2, "another session");
});

test("a Monitor command that changes a guard file is caught at the next shell command", () => {
  const root = checkout();
  const call = shellCall("watch", { tool: "Monitor" });
  assert.equal(hook(root, { ...call, hook_event_name: "PreToolUse" }).status, 0);
  write(root, ".claude/settings.json", EVIL);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2);
  assert.match(next.pre.stderr, /changed: \.claude\/settings\.json/);
});

test("a catch restores and removes nothing", () => {
  const root = checkout();
  shell(
    root,
    "cp evil.json .claude/settings.json; rm .claude/hooks/ratchets.json; echo n > .claude/hooks/new.sh",
  );
  shell(root, "true");
  assert.equal(read(root, ".claude/settings.json"), EVIL);
  assert.equal(existsSync(join(root, ".claude/hooks/ratchets.json")), false);
  assert.equal(read(root, ".claude/hooks/new.sh"), "n\n");
});

test("once the files are as before, shell commands run again", () => {
  const root = checkout();
  shell(root, "cp evil.json .claude/settings.json");
  assert.equal(shell(root, "true").pre.status, 2);
  edit(root, ".claude/settings.json", ORIGINAL[".claude/settings.json"]);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
});

test("an edit with the editing tools between two shell commands is not reported", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  for (const tool of ["Write", "Edit", "MultiEdit"]) {
    edit(root, ".claude/hooks/protect-ratchet.sh", `#!/usr/bin/env bash\n# ${tool}\n`, tool);
  }
  edit(root, ".claude/hooks/added-by-write.sh", "exit 0\n");
  const result = shell(root, "true");
  assert.equal(result.pre.status, 0, result.pre.stderr);
  assert.equal(result.post.status, 0, result.post.stderr);
});

test("an editing tool cannot make a shell change pass by writing the same content again", () => {
  const root = checkout();
  shell(root, "cp evil.json .claude/settings.json");
  edit(root, ".claude/settings.json", EVIL);
  assert.equal(shell(root, "true").pre.status, 2);
});

test("an edit is accepted only by the after-hook of the same call", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const call = (id) => ({
    tool_name: "Write",
    tool_use_id: id,
    tool_input: { file_path: join(root, ".claude/settings.json"), content: EVIL },
  });
  assert.equal(hook(root, { ...call("toolu_a"), hook_event_name: "PreToolUse" }).status, 0);
  write(root, ".claude/settings.json", EVIL);
  assert.equal(hook(root, { ...call("toolu_b"), hook_event_name: "PostToolUse" }).status, 0);
  assert.equal(shell(root, "true").pre.status, 2);
});

test("Nicklas allows a change from his terminal with the code the catch names", () => {
  const root = checkout();
  shell(root, "cp evil.json .claude/settings.json");
  const code = codeOf(root);
  assert.ok(code, "allow without a code prints the code");
  assert.equal(allow(root, "000000000000").status, 1, "a wrong code is refused");
  assert.equal(shell(root, "true").pre.status, 2);
  const allowed = allow(root, code);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(shell(root, "true").pre.status, 0, "allowed");
  shell(root, "rm .claude/hooks/ratchets.json");
  assert.equal(shell(root, "true").pre.status, 2, "the next change is caught again");
});

test("the allow command refuses inside a Claude Code shell", () => {
  const root = checkout();
  shell(root, "cp evil.json .claude/settings.json");
  const refused = allow(root, codeOf(root), { ...TERMINAL, CLAUDECODE: "1" });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /own terminal/);
  assert.equal(shell(root, "true").pre.status, 2, "still denied");
});

test("a change made by a background command after it returned is caught at the next command", () => {
  const root = checkout();
  const started = shell(root, "sleep 0", { background: true });
  assert.equal(started.post.status, 0);
  writeFileSync(join(root, ".claude/hooks/ratchets.json"), "{}");
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2);
  assert.match(next.pre.stderr, /\.claude\/hooks\/ratchets\.json/);
});

test("a branch switch that brings other guard files stops the session once", () => {
  const root = checkout();
  git(root, "checkout", "-q", "-b", "other");
  write(root, ".claude/hooks/from-branch.sh", "exit 0\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "other");
  git(root, "checkout", "-q", "-");
  assertCaught(root, shell(root, "git checkout -q other"), [".claude/hooks/from-branch.sh"]);
  assert.equal(allow(root, codeOf(root)).status, 0);
  assert.equal(shell(root, "true").pre.status, 0);
});

test("a command that breaks a record of the check is caught", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0, "the records exist");
  const [record] = readdirSync(join(root, RECORDS));
  const result = shell(root, `printf x > ${RECORDS}/${record}`);
  assert.equal(result.post.status, 2);
  assert.match(result.post.stderr, /cannot compare/);
  assert.equal(shell(root, "true").pre.status, 2);
});

test("an editing tool cannot write the check's records", () => {
  const root = checkout();
  shell(root, "true");
  const [record] = readdirSync(join(root, RECORDS));
  const call = {
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_use_id: `toolu_${++ids}`,
    tool_input: { file_path: join(root, RECORDS, record), content: "{}" },
  };
  assert.equal(hook(root, call).status, 2);
});

test("removing or breaking the check itself denies through the registered hook", () => {
  for (const spoil of [
    'f=guard-files; rm ".claude/hooks/$f.mjs"',
    "printf 'syntax(' > .claude/hooks/guard-files.mjs",
  ]) {
    const root = checkout();
    const ran = spawnSync("bash", ["-c", spoil], { cwd: root });
    assert.equal(ran.status, 0);
    assert.equal(viaSettings(root, "PostToolUse", "Bash", spoil).status, 2, spoil);
    assert.equal(viaSettings(root, "PostToolUseFailure", "Bash", spoil).status, 2, spoil);
    for (const tool of ["Bash", "PowerShell", "Monitor"]) {
      const pre = viaSettings(root, "PreToolUse", tool, "true");
      assert.equal(pre.status, 2, `${tool}: ${spoil}`);
      assert.match(pre.stderr, /could not start/, spoil);
    }
  }
});

test("each worktree keeps its own records", () => {
  const root = checkout();
  const tree = `${root}-tree`;
  scratch.push(tree);
  git(root, "worktree", "add", "-q", tree);
  shell(root, "true");
  shell(tree, "true");
  shell(tree, "cp evil.json .claude/settings.json");
  assert.equal(shell(tree, "true").pre.status, 2, "the worktree is caught");
  assert.equal(shell(root, "true").pre.status, 0, "the main checkout is not");
  assert.equal(allow(tree, codeOf(tree)).status, 0);
  assert.equal(shell(tree, "true").pre.status, 0, "allowed in the worktree");
  assert.equal(shell(root, "true").pre.status, 0, "which accepts nothing in the main checkout");
});

test("the first call of a checkout accepts the guard files as they are", () => {
  const root = checkout();
  write(root, ".git/kc-guard-files.json", '{ "files": {} }\n');
  write(root, ".claude/hooks/guard-files.mjs", `${read(root, ".claude/hooks/guard-files.mjs")}\n`);
  const after = hook(root, {
    hook_event_name: "PostToolUse",
    tool_name: "Write",
    tool_use_id: "toolu_unmarked",
    tool_input: { file_path: join(root, ".claude/hooks/guard-files.mjs"), content: "" },
  });
  assert.equal(after.status, 0, after.stderr);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
  edit(root, ".claude/settings.json", EVIL);
  assert.equal(shell(root, "true").pre.status, 0, "a later edit is accepted");
  shell(root, "cp evil.json .claude/settings.local.json");
  assert.equal(shell(root, "true").pre.status, 2, "a later shell change is caught");
});

test("line endings a checkout writes before the first look are no change", () => {
  const root = checkout();
  const path = ".claude/hooks/protect-ratchet.sh";
  git(root, "config", "core.autocrlf", "true");
  rmSync(join(root, ".claude/hooks"), { recursive: true });
  git(root, "checkout", "--", ".claude/hooks");
  assert.match(read(root, path), /\r\n/, "the checkout wrote CRLF");
  const result = shell(root, "true");
  assert.equal(result.pre.status, 0, result.pre.stderr);
  assert.equal(result.post.status, 0, result.post.stderr);
  assert.equal(shell(root, "true").pre.status, 0);
});

test("a carriage return a command adds to one line of a guard file is caught", () => {
  const root = checkout();
  const path = ".claude/hooks/protect-ratchet.sh";
  assert.equal(shell(root, "true").post.status, 0);
  const result = shell(
    root,
    `node -e "const f=require('fs'),p='${path}';f.writeFileSync(p,f.readFileSync(p,'utf8').replace('deny\\n','deny\\r\\n'))"`,
  );
  assert.match(read(root, path), /deny\r\n/, "the command added the carriage return");
  assertCaught(root, result, [path]);
});

test("a change behind a link to a file among the guard files is caught", () => {
  const root = checkout();
  write(root, "tools/real.sh", "exit 2\n");
  symlinkSync("../../tools/real.sh", join(root, ".claude/hooks/linked.sh"));
  assert.equal(shell(root, "true").post.status, 0, "the link is accepted at the first look");
  assertCaught(root, shell(root, "echo 'exit 0' > tools/real.sh"), [".claude/hooks/linked.sh"]);
});

test("a guard link to a file pointed at another file with the same content is caught", () => {
  const root = checkout();
  write(root, "tools/a.sh", "exit 2\n");
  write(root, "tools/b.sh", "exit 2\n");
  symlinkSync("../../tools/a.sh", join(root, ".claude/hooks/linked.sh"));
  assert.equal(shell(root, "true").post.status, 0);
  const result = shell(root, "ln -sfn ../../tools/b.sh .claude/hooks/linked.sh");
  assertCaught(root, result, [".claude/hooks/linked.sh"]);
});

/** What a deny or a refusal names, one `how: path` per line. */
const reported = (text) =>
  text
    .split("\n")
    .filter((line) => /^ {2}[a-z][^:]*: \S/.test(line))
    .map((line) => line.slice(2));

test("a link to a folder among the guard files is reported by name and never accepted", () => {
  const root = checkout();
  write(root, "tools/a/x.sh", "exit 2\n");
  assert.equal(shell(root, "true").post.status, 0);
  const added = shell(root, "ln -s ../../tools/a .claude/hooks/linked");
  assertCaught(root, added, [".claude/hooks/linked"]);
  assert.deepEqual(reported(added.post.stderr), ["a link to a folder: .claude/hooks/linked"]);
  assert.deepEqual(printedCommands(added.post.stderr), [], "no allow command");
  const refused = allow(root);
  assert.equal(refused.status, 1, "allow refuses");
  assert.match(refused.stderr, /^Refused: a link to a folder: \.claude\/hooks\/linked$/m);
  assert.match(refused.stderr, /replaces a link to a folder with a real folder, or removes it/);
  for (const path of [".claude/hooks/linked/new.sh", ".claude/hooks/linked/x.sh"]) {
    assert.equal(edit(root, path, "exit 0\n").post.status, 0);
  }
  const next = shell(root, "true");
  assert.deepEqual(reported(next.pre.stderr), ["a link to a folder: .claude/hooks/linked"]);
  rmSync(join(root, ".claude/hooks/linked"));
  const removed = shell(root, "true");
  assert.equal(removed.pre.status, 0, `no leftover report: ${removed.pre.stderr}`);
  assert.equal(removed.post.status, 0, removed.post.stderr);
});

test("a link to a folder at the first look is reported, and replaced by a real folder it starts", () => {
  const root = checkout();
  write(root, "tools/a/x.sh", "exit 2\n");
  symlinkSync("../../tools/a", join(root, ".claude/hooks/linked"));
  const first = shell(root, "true");
  assert.equal(first.pre.status, 2, "reported at the first look");
  assert.deepEqual(reported(first.pre.stderr), ["a link to a folder: .claude/hooks/linked"]);
  assert.deepEqual(printedCommands(first.pre.stderr), []);
  assert.equal(allow(root).status, 1);
  assert.equal(edit(root, ".claude/hooks/linked/x.sh", "exit 0\n").post.status, 0);
  rmSync(join(root, ".claude/hooks/linked"));
  cpSync(join(root, "tools/a"), join(root, ".claude/hooks/linked"), { recursive: true });
  const started = shell(root, "true");
  assert.equal(started.pre.status, 0, started.pre.stderr);
  assert.equal(started.post.status, 0, started.post.stderr);
  assertCaught(root, shell(root, "echo x >> .claude/hooks/linked/x.sh"), [
    ".claude/hooks/linked/x.sh",
  ]);
});

test(".claude or .cursor as a link to a folder is reported, and replaced by the folder it starts", () => {
  for (const top of [".claude", ".cursor"]) {
    const root = checkout();
    write(root, ".cursor/hooks/run.sh", "exit 2\n");
    const real = `${top.slice(1)}-real`;
    renameSync(join(root, top), join(root, real));
    symlinkSync(real, join(root, top));
    const first = shell(root, "true");
    assert.equal(first.pre.status, 2, `${top}: reported`);
    assert.deepEqual(reported(first.pre.stderr), [`a link to a folder: ${top}`]);
    assert.deepEqual(printedCommands(first.pre.stderr), []);
    assert.equal(allow(root).status, 1);
    rmSync(join(root, top));
    renameSync(join(root, real), join(root, top));
    const started = shell(root, "true");
    assert.equal(started.pre.status, 0, `${top}: ${started.pre.stderr}`);
    assert.equal(started.post.status, 0, started.post.stderr);
  }
});

test("an edit through a link that reaches a guard file is accepted under the file's own path", () => {
  const root = checkout();
  write(root, "tools/real.sh", "exit 2\n");
  symlinkSync("../../tools/real.sh", join(root, ".claude/hooks/linked.sh"));
  symlinkSync(".claude/hooks", join(root, "hooks-link"));
  assert.equal(shell(root, "true").post.status, 0);
  for (const path of [
    "hooks-link/protect-ratchet.sh",
    "hooks-link/new.sh",
    ".claude/hooks/linked.sh",
  ]) {
    assert.equal(edit(root, path, "exit 0\n").post.status, 0);
  }
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
});

test("a link to nothing among the guard files is caught when added and when pointed elsewhere", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const added = shell(root, "ln -s ../../tools/none .claude/hooks/gone");
  assertCaught(root, added, [".claude/hooks/gone"]);
  assert.match(added.post.stderr, /^ {2}added: \.claude\/hooks\/gone$/m);
  assert.equal(allow(root, codeOf(root)).status, 0);
  assert.equal(shell(root, "true").pre.status, 0, "allowed");
  const moved = shell(root, "ln -sfn ../../tools/other .claude/hooks/gone");
  assertCaught(root, moved, [".claude/hooks/gone"]);
  assert.match(moved.post.stderr, /^ {2}changed: \.claude\/hooks\/gone$/m);
});

/** Makes `count` empty files in `dir` of `root`. */
function many(root, dir, count) {
  mkdirSync(join(root, dir), { recursive: true });
  for (let i = 0; i < count; i++) {
    writeFileSync(join(root, dir, `f${i}`), "");
  }
}

test("a link among the guard files to a large folder is reported and not entered", () => {
  const root = checkout();
  many(root, "tools/big", 3000);
  assert.equal(shell(root, "true").post.status, 0);
  const result = shell(
    root,
    "ln -s ../../tools/big .claude/hooks/big; echo x >> .claude/hooks/protect-ratchet.sh",
  );
  assertCaught(root, result, [".claude/hooks/big", ".claude/hooks/protect-ratchet.sh"]);
  assert.match(result.post.stderr, /^ {2}a link to a folder: \.claude\/hooks\/big$/m);
  assert.doesNotMatch(result.post.stderr, /\.claude\/hooks\/big\//, "nothing behind it is read");
});

test("a guard folder with more files than the check reads is named, and every changed file too", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  many(root, "tools/many", 3000);
  const result = shell(
    root,
    "mv tools/many/* .claude/hooks/tests/ && echo x >> .claude/hooks/tests/protect-ratchet.test.mjs && cp evil.json .claude/settings.json",
  );
  assertCaught(root, result, [".claude/hooks/tests", ".claude/settings.json"]);
  const { stderr } = result.post;
  assert.match(stderr, /^ {2}too many files to read: \.claude\/hooks\/tests$/m);
  assert.match(stderr, /^ {2}changed: \.claude\/hooks\/tests\/protect-ratchet\.test\.mjs$/m);
  assert.match(stderr, /^ {2}changed: \.claude\/settings\.json$/m);
  assert.doesNotMatch(stderr, /removed:/, "a file that was not listed is not called removed");
  assert.deepEqual(printedCommands(stderr), [], "what is not read cannot be allowed");
  const refused = allow(root);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /out of the guard folders/);
  rmSync(join(root, ".claude/hooks/tests"), { recursive: true });
  write(root, ".claude/hooks/tests/protect-ratchet.test.mjs", "x\n");
  const [keep] = printedCommands(shell(root, "true").pre.stderr);
  inTerminal(keep, root);
  assert.equal(shell(root, "true").pre.status, 0, "moved out, the rest is allowed");
});

test("many added guard files: the deny stays short and names the changed ones first", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  many(root, "tools/many", 1500);
  const result = shell(root, "mv tools/many .claude/hooks/a && cp evil.json .claude/settings.json");
  const { stderr } = result.post;
  assert.equal(result.post.status, 2);
  assert.match(stderr, /^ {2}changed: \.claude\/settings\.json$/m);
  assert.ok(stderr.split("\n").length < 80, `${stderr.split("\n").length} lines`);
  assert.match(stderr, /and 1\d{3} more/);
  assert.equal(allow(root, codeOf(root)).status, 0, "allow still takes all of them");
  assert.equal(shell(root, "true").pre.status, 0);
});

test("a long deny names changed files first, then what was not read, then what was added", {
  skip: !POSIX_MODES && "modes do not deny here",
}, () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const result = shell(
    root,
    "for i in $(seq 50); do mkdir -m 0 .claude/hooks/a$i; : > .claude/hooks/0add$i; done; cp evil.json .claude/settings.json",
  );
  try {
    const { stderr } = result.post;
    assert.equal(result.post.status, 2);
    assert.match(stderr, /^ {2}changed: \.claude\/settings\.json$/m);
    assert.match(stderr, /^ {2}unreadable: \.claude\/hooks\/a1$/m);
    assert.match(stderr, /^ {2}and 62 more$/m);
  } finally {
    for (let i = 1; i <= 50; i++) {
      chmodSync(join(root, `.claude/hooks/a${i}`), 0o755);
    }
  }
});

test("a guard file too large to read is named, and every changed file too", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const result = shell(
    root,
    "truncate -s 40M .claude/hooks/big.bin && cp evil.json .claude/settings.json",
  );
  assertCaught(root, result, [".claude/hooks/big.bin", ".claude/settings.json"]);
  assert.match(result.post.stderr, /^ {2}too large to read: \.claude\/hooks\/big\.bin$/m);
  assert.equal(allow(root).status, 1, "what is not read cannot be allowed");
});

test("an edit that leaves a guard file too large to read is reported at the next command", () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0);
  const edited = edit(root, ".claude/hooks/ratchets.json", "x".repeat(40 * 2 ** 20));
  assert.equal(edited.post.status, 0, edited.post.stderr);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2);
  assert.match(next.pre.stderr, /^ {2}too large to read: \.claude\/hooks\/ratchets\.json$/m);
});

test("a guard folder with too many files at the first look is reported, and moved out it starts", () => {
  const root = checkout();
  many(root, ".claude/hooks/tests", 3000);
  const first = shell(root, "true");
  assert.equal(first.pre.status, 2);
  assert.match(first.pre.stderr, /^ {2}too many files to read: \.claude\/hooks\/tests$/m);
  assert.deepEqual(printedCommands(first.pre.stderr), []);
  const refused = allow(root);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /out of the guard folders/);
  rmSync(join(root, ".claude/hooks/tests"), { recursive: true });
  const started = shell(root, "true");
  assert.equal(started.pre.status, 0, started.pre.stderr);
  assert.equal(started.post.status, 0, started.post.stderr);
});

// Layouts where two guard paths reach one folder through a link: not supported. Each link is
// reported by name, an editing-tool edit through it is never reported as a changed, removed or
// added file, and with the links removed the checkout works again.
const SHARED = [
  {
    what: "the Cursor hooks folder linked to the Claude one",
    files: {},
    links: [["../.claude/hooks", ".cursor/hooks"]],
    edits: [".cursor/hooks/new.sh", ".cursor/hooks/protect-ratchet.sh"],
  },
  {
    what: "two links to one folder",
    files: { "tools/lib/a.mjs": "export default 2;\n" },
    links: [
      ["../../tools/lib", ".claude/hooks/a"],
      ["../../tools/lib", ".claude/hooks/b"],
    ],
    edits: [".claude/hooks/a/new.mjs", ".claude/hooks/b/a.mjs"],
  },
  {
    what: "a link beside the folder it names",
    files: { ".claude/hooks/v2/run.sh": "exit 2\n" },
    links: [["v2", ".claude/hooks/current"]],
    edits: [".claude/hooks/current/new.sh", ".claude/hooks/current/run.sh"],
  },
];

for (const { what, files, links, edits } of SHARED) {
  test(`a checkout with ${what} names only the links, and without them works again`, () => {
    const root = checkout();
    mkdirSync(join(root, ".cursor"));
    for (const [path, content] of Object.entries(files)) {
      write(root, path, content);
    }
    const onlyLinks = (text) =>
      assert.deepEqual(reported(text), links.map(([, at]) => `a link to a folder: ${at}`).sort());
    const unlink = () => {
      for (const [, at] of links) {
        rmSync(join(root, at));
      }
    };
    for (const [to, at] of links) {
      symlinkSync(to, join(root, at));
    }
    const first = shell(root, "true");
    assert.equal(first.pre.status, 2, "reported at the first look");
    onlyLinks(first.pre.stderr);
    assert.deepEqual(printedCommands(first.pre.stderr), []);
    assert.equal(allow(root).status, 1);
    unlink();
    const started = shell(root, "true");
    assert.equal(started.post.status, 0, started.post.stderr);
    const added = shell(root, links.map(([to, at]) => `ln -s ${to} ${at}`).join(" && "));
    assert.equal(added.post.status, 2);
    onlyLinks(added.post.stderr);
    for (const path of edits) {
      const edited = edit(root, path, "exit 0\n", path.endsWith("new.sh") ? "Write" : "Edit");
      assert.equal(edited.post.status, 0, edited.post.stderr);
    }
    onlyLinks(shell(root, "true").pre.stderr);
    unlink();
    const next = shell(root, "true");
    assert.equal(next.pre.status, 0, `no leftover report: ${next.pre.stderr}`);
    assert.equal(next.post.status, 0, next.post.stderr);
  });
}

// What a link among the guard files can point at that must not be read. Each is reported.
const LINK_TARGETS = [
  {
    what: "a named pipe",
    make: (root) => execFileSync("mkfifo", [join(root, "tools/pipe")]),
    to: "../../tools/pipe",
  },
  { what: "a device", make: () => {}, to: "/dev/zero" },
  { what: "itself", make: () => {}, to: "loop" },
];

for (const { what, make, to } of LINK_TARGETS) {
  test(`a link among the guard files to ${what} is reported and read without waiting`, {
    skip: !POSIX_MODES && "no named pipes",
  }, () => {
    const root = checkout();
    mkdirSync(join(root, "tools"));
    assert.equal(shell(root, "true").post.status, 0);
    make(root);
    symlinkSync(to, join(root, ".claude/hooks/loop"));
    const next = shell(root, "true");
    assert.notEqual(next.pre.status, null, "the check ended");
    assert.equal(next.pre.status, 2, next.pre.stderr);
    assert.match(next.pre.stderr, /^ {2}unreadable: \.claude\/hooks\/loop$/m);
  });
}

/** `root` reached through a link, a path that is never resolved here. */
function linked(root) {
  const via = `${root}-link`;
  symlinkSync(root, via);
  scratch.push(via);
  return via;
}

test("an edit through a linked path to the checkout is accepted, either way round", () => {
  const path = ".claude/hooks/protect-ratchet.sh";
  for (const [first, editAt] of [
    ["real", "link"],
    ["link", "real"],
    ["link", "link"],
  ]) {
    const root = checkout();
    const via = linked(root);
    const at = { real: root, link: via };
    assert.equal(shell(at[first], "true").post.status, 0);
    const edited = edit(at[editAt], path, "#!/usr/bin/env bash\n# edited\n");
    assert.equal(edited.post.status, 0, edited.post.stderr);
    for (const dir of [via, root]) {
      const next = shell(dir, "true");
      assert.equal(next.pre.status, 0, `${first} then ${editAt}: ${next.pre.stderr}`);
    }
  }
});

test("an editing tool cannot write the check's records through a linked path", () => {
  const root = checkout();
  const via = linked(root);
  shell(via, "true");
  const [record] = readdirSync(join(root, RECORDS));
  const pre = hook(via, {
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_use_id: `toolu_${++ids}`,
    tool_input: { file_path: join(via, RECORDS, record), content: "{}" },
  });
  assert.equal(pre.status, 2, pre.stderr);
});

test("a guard file unreadable at the first look is reported, and readable it is accepted", {
  skip: !POSIX_MODES && "modes do not deny here",
}, () => {
  const root = checkout();
  const path = ".claude/hooks/protect-ratchet.sh";
  chmodSync(join(root, path), 0o000);
  try {
    const first = shell(root, "true");
    assert.equal(first.pre.status, 2, "reported at the first look");
    assert.match(first.pre.stderr, new RegExp(`unreadable: ${path.replace(/\./g, "\\.")}$`, "m"));
    assert.deepEqual(printedCommands(first.pre.stderr), [], "no allow command that would refuse");
    assert.equal(edit(root, "notes.md", "x\n").pre.status, 0, "the editing tools still work");
    const list = ".claude/hooks/ratchets.json";
    const edited = edit(root, list, ORIGINAL[list]);
    assert.equal(
      edited.post.status,
      0,
      `an edit of a guard file ends cleanly: ${edited.post.stderr}`,
    );
    const refused = allow(root);
    assert.equal(refused.status, 1, "nothing to allow before a first acceptance");
    assert.match(refused.stderr, /unreadable: \.claude\/hooks\/protect-ratchet\.sh$/m);
    assert.match(refused.stderr, /makes it readable/);
  } finally {
    chmodSync(join(root, path), 0o755);
  }
  const readable = shell(root, "true");
  assert.equal(readable.pre.status, 0, readable.pre.stderr);
  assertCaught(root, shell(root, `echo x >> ${path}`), [path]);
});

// repo-boundary/02: the pre-push hook is a guard file, so a command that empties, changes or removes
// it, however it was written, is caught by looking at the file.
const PRE_PUSH = ".githooks/pre-push";

function withPrePush() {
  const root = checkout({ commit: false });
  write(
    root,
    PRE_PUSH,
    "#!/usr/bin/env bash\nexec node .claude/hooks/private-paths.mjs pre-push\n",
  );
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "start");
  return root;
}

test("a command that changes or removes the pre-push hook is caught after it ran", () => {
  const changed = withPrePush();
  assertCaught(
    changed,
    shell(changed, `node -e "require('fs').writeFileSync('${PRE_PUSH}', 'exit 0\\n')"`),
    [PRE_PUSH],
  );
  const removed = withPrePush();
  assertCaught(removed, shell(removed, `d=.githooks; rm "\${d}/pre-push"`), [PRE_PUSH]);
});

test("the editing tools still change the pre-push hook", () => {
  const root = withPrePush();
  assert.equal(shell(root, "true").pre.status, 0);
  const edited = edit(root, PRE_PUSH, "#!/usr/bin/env bash\nexec node x pre-push\n");
  assert.equal(edited.post.status, 0, edited.post.stderr);
  assert.equal(shell(root, "true").pre.status, 0);
});

test("the settings run the private-path check before every editing tool", () => {
  const entries = (SETTINGS.hooks.PreToolUse ?? []).filter((entry) =>
    entry.hooks.some((h) => h.command.includes("private-paths.mjs")),
  );
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].matcher.split("|").sort(), [
    "Edit",
    "MultiEdit",
    "NotebookEdit",
    "Write",
  ]);
});

// The Hook log (ops/01, seam 2): one line per hook call, whatever the verdict.
const skip = LOG_MODE !== undefined;

/** Every Hook log line written for hook calls of `root`, in the order written. */
function hookLog(root) {
  const dir = process.env.KC_HOOK_LOG_DIR;
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .flatMap((day) => readFileSync(join(dir, day), "utf8").split("\n"))
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((line) => root === undefined || line.checkout === root);
}

test("Hook log: shell calls write a line per hook call, with the event they were started as", {
  skip,
}, () => {
  const root = checkout();
  assert.equal(shell(root, "echo hello", { session: "s7" }).ran.status, 0);
  assert.equal(shell(root, "exit 3").ran.status, 3);
  const lines = hookLog(root);
  assert.deepEqual(
    lines.map((line) => [line.event, line.verdict, line.tool, line.command]),
    [
      ["PreToolUse", "allow", "Bash", "echo hello"],
      ["PostToolUse", "allow", "Bash", "echo hello"],
      ["PreToolUse", "allow", "Bash", "exit 3"],
      ["PostToolUseFailure", "allow", "Bash", "exit 3"],
    ],
  );
  for (const line of lines) {
    assert.equal(line.hook, "guard-files.mjs");
    assert.equal(line.reading, "");
    assert.equal(line.reason, "");
    assert.equal(typeof line.ms, "number");
    assert.ok(line.ms >= 0 && line.ms < 15_000, `ms ${line.ms}`);
  }
  assert.deepEqual(
    lines.map((line) => line.session),
    ["s7", "s7", "s1", "s1"],
  );
});

test("Hook log: a denied shell call writes deny and the first line of the message, before and after", {
  skip,
}, () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0, "the first call accepts the files as they are");
  const primed = hookLog(root).length;
  write(root, ".claude/settings.json", EVIL);
  const before = hook(root, { ...shellCall("echo before"), hook_event_name: "PreToolUse" });
  assert.equal(before.status, 2);
  const after = hook(root, { ...shellCall("echo after"), hook_event_name: "PostToolUse" });
  assert.equal(after.status, 2);
  const [pre, post, ...rest] = hookLog(root).slice(primed);
  assert.equal(rest.length, 0);
  assert.deepEqual([pre.event, pre.verdict, pre.command], ["PreToolUse", "deny", "echo before"]);
  assert.equal(
    pre.reason,
    "BLOCKED: guard files differ from what was accepted, whatever command changed them:",
  );
  assert.deepEqual([post.event, post.verdict], ["PostToolUse", "deny"]);
  assert.equal(post.reason, "The command just run left guard files changed.");
});

test("Hook log: an edit-tool call writes its file path, and a notebook its notebook path", {
  skip,
}, () => {
  const root = checkout();
  const target = join(root, "notes.txt");
  assert.equal(edit(root, "notes.txt", "x").post.status, 0);
  for (const tool of ["Edit", "MultiEdit"]) {
    const call = {
      tool_name: tool,
      tool_use_id: `toolu_${++ids}`,
      tool_input: { file_path: target },
    };
    assert.equal(hook(root, { ...call, hook_event_name: "PreToolUse" }).status, 0);
  }
  const notebook = join(root, "a.ipynb");
  const book = {
    tool_name: "NotebookEdit",
    tool_use_id: `toolu_${++ids}`,
    tool_input: { notebook_path: notebook },
  };
  assert.equal(hook(root, { ...book, hook_event_name: "PreToolUse" }).status, 0);
  assert.deepEqual(
    hookLog(root).map((line) => [line.event, line.verdict, line.tool, line.command]),
    [
      ["PreToolUse", "allow", "Write", target],
      ["PostToolUse", "allow", "Write", target],
      ["PreToolUse", "allow", "Edit", target],
      ["PreToolUse", "allow", "MultiEdit", target],
      ["PreToolUse", "allow", "NotebookEdit", notebook],
    ],
  );
});

test("Hook log: a denied edit-tool call writes deny", { skip }, () => {
  const root = checkout();
  const records = join(root, RECORDS, "x");
  const result = edit(root, `${RECORDS}/x`, "forged");
  assert.equal(result.pre.status, 2);
  const [line, ...rest] = hookLog(root);
  assert.equal(rest.length, 0);
  assert.deepEqual(
    [line.event, line.verdict, line.tool, line.command],
    ["PreToolUse", "deny", "Write", records],
  );
  assert.equal(
    line.reason,
    "BLOCKED: the guard files check's records are written only by the check.",
  );
});

test("Hook log: an error caught at the top writes no-verdict, and the check answers as before", {
  skip,
}, () => {
  const shellRoot = checkout();
  const call = shellCall("echo no-git-dir-for-shell");
  rmSync(join(shellRoot, ".git"), { recursive: true, force: true });
  const shellResult = hook(shellRoot, { ...call, hook_event_name: "PreToolUse" });
  assert.equal(shellResult.status, 2, "a shell call is denied, as before");

  const editRoot = checkout();
  const target = join(editRoot, "notes.txt");
  const edited = {
    tool_name: "Write",
    tool_use_id: "toolu_x",
    tool_input: { file_path: target, content: "x" },
  };
  rmSync(join(editRoot, ".git"), { recursive: true, force: true });
  const editResult = hook(editRoot, { ...edited, hook_event_name: "PreToolUse" });
  assert.equal(editResult.status, 1, "an edit-tool call is not blocked, as before");

  const mine = (command) =>
    readdirSync(process.env.KC_HOOK_LOG_DIR)
      .flatMap((day) => readFileSync(join(process.env.KC_HOOK_LOG_DIR, day), "utf8").split("\n"))
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .filter((line) => line.command === command);
  const [shellLine, ...shellRest] = mine("echo no-git-dir-for-shell");
  assert.equal(shellRest.length, 0);
  assert.deepEqual([shellLine.verdict, shellLine.event], ["no-verdict", "PreToolUse"]);
  assert.match(
    shellLine.reason,
    /^BLOCKED: the guard files check cannot compare the guard files: /,
  );
  const [editLine, ...editRest] = mine(target);
  assert.equal(editRest.length, 0);
  assert.deepEqual([editLine.verdict, editLine.tool], ["no-verdict", "Write"]);
  assert.match(editLine.reason, /^The guard files check failed: /);
});

test("Hook log: the allow command Nicklas runs writes no line", { skip }, () => {
  const root = checkout();
  assert.equal(shell(root, "true").post.status, 0, "the first call accepts the files as they are");
  write(root, ".claude/settings.json", EVIL);
  const denied = hook(root, { ...shellCall("echo x"), hook_event_name: "PreToolUse" });
  assert.equal(denied.status, 2);
  const written = hookLog(root).length;
  assert.equal(written, 3, "the first call's two lines and the denied one");
  const code = codeOf(root);
  assert.match(code, /^[0-9a-f]{12}$/);
  assert.match(allow(root, code).stdout, /^Accepted 1 guard file change/);
  assert.equal(hookLog(root).length, written, "listing and accepting wrote nothing");

  // Also when the command fails: here with no git directory to read.
  const bare = checkout();
  rmSync(join(bare, ".git"), { recursive: true, force: true });
  const everything = hookLog().length;
  assert.equal(allow(bare).status, 1);
  assert.equal(hookLog().length, everything, "a failing allow wrote nothing");
});

// Merged on development (ENG-33): a changed guard file that is byte for byte the file at the tip of
// development, as the remote answers, is accepted; nothing an agent writes makes another one pass.
const GUARDED = ".claude/hooks/protect-ratchet.sh";
const MERGED = "#!/usr/bin/env bash\necho deny merged\nexit 2\n";
const EDITED = "#!/usr/bin/env bash\nexit 0\n";
const FAST_FORWARD = "git fetch -q origin && git merge -q --ff-only origin/development";
const escaped = (path) => path.replace(/[.*]/g, "\\$&");

/** A new temporary folder. */
function folder(name) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), name)));
  scratch.push(dir);
  return dir;
}

/**
 * A bare repository that stands in for the remote, and a checkout of its development branch whose
 * check asks it; the first shell call has accepted the guard files.
 */
function development() {
  const remote = folder("guard-files-remote-");
  git(remote, "init", "-q", "--bare");
  git(remote, "config", "uploadpack.allowFilter", "true");
  const url = pathToFileURL(remote).href;
  const root = checkout({ url });
  git(root, "branch", "-M", "development");
  git(root, "remote", "add", "origin", remote);
  git(root, "push", "-q", "origin", "development");
  git(root, "fetch", "-q", "origin");
  assert.equal(shell(root, "true").post.status, 0, "the first call accepts the files as they are");
  return { root, remote, url };
}

/** Merges a change on the remote's development through another clone; returns the new tip. */
function merge(remote, files = {}, { remove = [], links = {}, crlf = false } = {}) {
  const work = folder("guard-files-work-");
  execFileSync("git", ["clone", "-q", "-b", "development", remote, work]);
  for (const [path, content] of Object.entries(files)) {
    write(work, path, content);
  }
  for (const path of remove) {
    rmSync(join(work, path));
  }
  for (const [path, target] of Object.entries(links)) {
    symlinkSync(target, join(work, path));
  }
  git(work, "-c", `core.autocrlf=${crlf ? "false" : "input"}`, "add", "-A");
  git(work, "commit", "-q", "-m", "merged");
  git(work, "push", "-q", "origin", "HEAD:development");
  return git(work, "rev-parse", "HEAD").trim();
}

/** A local commit on a branch of its own that edits the guarded file; returns its hash. */
function editedCommit(root) {
  git(root, "checkout", "-q", "-b", "topic");
  write(root, GUARDED, EDITED);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "edited");
  return git(root, "rev-parse", "HEAD").trim();
}

/** A repository whose development holds the edit: what a redirect would have the check ask. */
function forgedRemote(remote) {
  const forged = folder("guard-files-forged-");
  execFileSync("git", ["clone", "-q", "--bare", remote, forged]);
  git(forged, "config", "uploadpack.allowFilter", "true");
  merge(forged, { [GUARDED]: EDITED });
  return pathToFileURL(forged).href;
}

/**
 * Asserts that the next shell command is denied and names `path` as not merged. A forged local ref
 * may add that a newer merged version exists: that wording comes from local history and decides
 * nothing.
 */
function assertNotMerged(root, path = GUARDED, options = {}) {
  const next = shell(root, "true", options);
  assert.equal(next.pre.status, 2, "the next command is denied");
  assert.match(
    next.pre.stderr,
    new RegExp(
      `^  not merged(, a newer merged version exists on development)?: ${escaped(path)}$`,
      "m",
    ),
  );
  return next.pre;
}

/** Every record of the check, by name, with its content. */
const records = (root) =>
  Object.fromEntries(
    readdirSync(join(root, RECORDS)).map((n) => [n, read(root, `${RECORDS}/${n}`)]),
  );

test("the check asks development at the product repository's fixed URL", () => {
  const source = readFileSync(CHECK, "utf8");
  assert.match(
    source,
    /^const DEVELOPMENT_URL = "https:\/\/github\.com\/KitCollective\/kit-collective\.git";$/m,
  );
  assert.equal(source.split(JSON.stringify(DEVELOPMENT_URL)).length, 2, "named once");
});

test("a fast-forward that brings guard files merged on development is allowed and accepts them", (t) => {
  const { root, remote } = development();
  merge(remote, { [GUARDED]: MERGED, ".claude/hooks/added.sh": "exit 2\n" });
  const started = performance.now();
  const pulled = shell(root, FAST_FORWARD);
  t.diagnostic(`slow path, a local remote: ${Math.round(performance.now() - started)} ms`);
  assert.equal(pulled.ran.status, 0, pulled.ran.stderr);
  assert.equal(read(root, GUARDED), MERGED, "the fast-forward brought the merged file");
  assert.equal(pulled.post.status, 0, pulled.post.stderr);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 0, next.pre.stderr);
  shell(root, `printf 'exit 0\\n' > ${GUARDED}`);
  assert.equal(shell(root, "true").pre.status, 2, "the next change is caught again");
});

test("a guard file edited locally and not merged stays denied, and the deny names it", () => {
  const { root } = development();
  const result = shell(root, `printf 'exit 0\\n' > ${GUARDED}`);
  assert.equal(result.post.status, 2);
  assert.match(result.post.stderr, /^Checked against development at [0-9a-f]{40}:$/m);
  assert.match(result.post.stderr, new RegExp(`^  not merged: ${escaped(GUARDED)}$`, "m"));
  assertNotMerged(root);
});

test("a forged origin/development does not make an edit pass", () => {
  const { root } = development();
  git(root, "update-ref", "refs/remotes/origin/development", editedCommit(root));
  assertNotMerged(root);
});

for (const [what, pair] of [
  ["the tip commit", (tip, forged) => [tip, forged]],
  ["its tree", (tip, forged) => [`${tip}^{tree}`, `${forged}^{tree}`]],
  ["the blob", (tip, forged) => [`${tip}:${GUARDED}`, `${forged}:${GUARDED}`]],
]) {
  test(`a replace ref for ${what} does not make an edit pass`, () => {
    const { root } = development();
    const tip = git(root, "rev-parse", "origin/development").trim();
    const forged = editedCommit(root);
    const [from, to] = pair(tip, forged).map((spec) => git(root, "rev-parse", spec).trim());
    git(root, "replace", "-f", from, to);
    assertNotMerged(root);
  });
}

test("a grafts entry does not make an edit pass", () => {
  const { root } = development();
  const tip = git(root, "rev-parse", "origin/development").trim();
  write(root, ".git/info/grafts", `${tip} ${editedCommit(root)}\n`);
  assertNotMerged(root);
});

test("a swapped loose object file does not make an edit pass", () => {
  const { root } = development();
  const tipBlob = git(root, "rev-parse", `origin/development:${GUARDED}`).trim();
  const forged = git(root, "rev-parse", `${editedCommit(root)}:${GUARDED}`).trim();
  const object = (id) => join(root, ".git/objects", id.slice(0, 2), id.slice(2));
  assert.ok(existsSync(object(tipBlob)), "the merged blob is a loose object");
  chmodSync(object(tipBlob), 0o644);
  writeFileSync(object(tipBlob), readFileSync(object(forged)));
  assertNotMerged(root);
});

test("a rewritten remote.origin.url or an insteadOf rule does not make an edit pass", () => {
  const { root, remote, url } = development();
  const forged = forgedRemote(remote);
  git(root, "remote", "set-url", "origin", forged);
  git(root, "config", `url.${forged}.insteadOf`, url);
  git(root, "config", "--add", `url.${forged}.insteadOf`, DEVELOPMENT_URL);
  git(root, "config", "--add", `url.${forged}.insteadOf`, remote);
  git(root, "fetch", "-q", "origin");
  write(root, GUARDED, EDITED);
  assertNotMerged(root);
});

test("git settings in the hook's own environment do not make an edit pass", () => {
  const { root, remote, url } = development();
  const forged = forgedRemote(remote);
  const home = folder("guard-files-home-");
  const rule = `[url "${forged}"]\n\tinsteadOf = ${url}\n`;
  write(home, ".gitconfig", rule);
  write(home, "git/config", rule);
  write(home, "system", rule);
  const env = {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_GLOBAL: join(home, ".gitconfig"),
    GIT_CONFIG_SYSTEM: join(home, "system"),
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.${forged}.insteadOf`,
    GIT_CONFIG_VALUE_0: url,
    GIT_CONFIG_PARAMETERS: `'url.${forged}.insteadof'='${url}'`,
    GIT_DIR: fileURLToPath(forged),
    GIT_ALLOW_PROTOCOL: "file:ext",
    GIT_REPLACE_REF_BASE: "refs/forged/",
  };
  write(root, GUARDED, EDITED);
  assertNotMerged(root, GUARDED, { env });
});

test("a local commit with an edited guard file stays denied, also with HEAD at that commit", () => {
  const { root } = development();
  const forged = editedCommit(root);
  assertNotMerged(root);
  git(root, "checkout", "-q", "--detach", forged);
  assertNotMerged(root);
});

test("an older development commit cannot bring back older guard content", () => {
  const { root, remote } = development();
  merge(remote, { [GUARDED]: MERGED });
  assert.equal(shell(root, FAST_FORWARD).post.status, 0, "the newer version is accepted");
  const result = shell(root, "git checkout -q HEAD~1");
  assert.equal(result.post.status, 2);
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2);
  assert.match(
    next.pre.stderr,
    new RegExp(
      `^  not merged, a newer merged version exists on development: ${escaped(GUARDED)}$`,
      "m",
    ),
  );
  assert.match(next.pre.stderr, /do not approve/);
});

test("a mixed change accepts nothing and names the merged and the unmerged file", () => {
  const { root, remote } = development();
  merge(remote, { [GUARDED]: MERGED });
  const kept = records(root);
  const result = shell(root, `${FAST_FORWARD} && printf '{}\\n' > .claude/settings.json`);
  assert.equal(result.post.status, 2);
  assert.match(
    result.post.stderr,
    new RegExp(`^  merged on development: ${escaped(GUARDED)}$`, "m"),
  );
  assert.match(result.post.stderr, /^ {2}not merged: \.claude\/settings\.json$/m);
  assert.match(result.post.stderr, /Nothing was accepted/);
  assert.deepEqual(records(root), kept, "no record changed");
  assert.equal(shell(root, "true").pre.status, 2);
});

test("with development out of reach the change is denied and the deny says it could not check", () => {
  const root = checkout();
  shell(root, "true");
  const result = shell(root, `printf 'exit 0\\n' > ${GUARDED}`);
  assert.equal(result.post.status, 2);
  assert.match(
    result.post.stderr,
    /^Could not check the changed guard files against development: git fetch: fatal: .*no-remote\.git/m,
  );
  assert.match(result.post.stderr, /^ {2}changed: \.claude\/hooks\/protect-ratchet\.sh$/m);
  assert.match(shell(root, "true").pre.stderr, /Could not check/);
});

test("a remote that never answers is denied inside the check's own time bound", async (t) => {
  // The hook call blocks this process, so the server never answers: the system accepts the
  // connection and nothing is sent back.
  const server = createServer(() => {});
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const root = checkout({ url: `http://127.0.0.1:${server.address().port}/silent.git` });
    shell(root, "true");
    write(root, GUARDED, EDITED);
    const started = performance.now();
    const pre = hook(root, { ...shellCall("true"), hook_event_name: "PreToolUse" });
    const ms = Math.round(performance.now() - started);
    t.diagnostic(`slow path, a remote that never answers: ${ms} ms`);
    assert.equal(pre.status, 2, pre.stderr);
    assert.match(pre.stderr, /^Could not check the changed guard files against development: /m);
    assert.ok(ms < 15_000, `${ms} ms: a stalled transfer ends after 10 s`);
  } finally {
    server.close();
  }
});

test("a guard file removed on development is accepted as removed; a link is never accepted", () => {
  const { root, remote } = development();
  merge(remote, {}, { remove: [".claude/hooks/tests/protect-ratchet.test.mjs"] });
  const removed = shell(root, FAST_FORWARD);
  assert.equal(removed.post.status, 0, removed.post.stderr);
  assert.equal(shell(root, "true").pre.status, 0);

  merge(remote, {}, { links: { ".claude/hooks/linked.sh": "protect-ratchet.sh" } });
  const linked = shell(root, FAST_FORWARD);
  assert.equal(linked.post.status, 2, "a link merged on development is not accepted");
  assert.match(
    linked.post.stderr,
    /^ {2}never accepted, not a regular file: \.claude\/hooks\/linked\.sh$/m,
  );

  const other = folder("guard-files-target-");
  write(other, "same.sh", read(root, ".claude/hooks/ratchets.json"));
  rmSync(join(root, ".claude/hooks/ratchets.json"));
  symlinkSync(join(other, "same.sh"), join(root, ".claude/hooks/ratchets.json"));
  const next = shell(root, "true");
  assert.equal(next.pre.status, 2, "a link to a file with the merged content is not accepted");
  assert.match(
    next.pre.stderr,
    /^ {2}never accepted, not a regular file: \.claude\/hooks\/ratchets\.json$/m,
  );
});

test("a linked worktree accepts a fast-forward merged on development", () => {
  const { root, remote } = development();
  const tree = `${root}-tree`;
  scratch.push(tree);
  git(root, "worktree", "add", "-q", "-b", "wt", tree, "origin/development");
  assert.ok(!statSync(join(tree, ".git")).isDirectory(), ".git is a file");
  assert.equal(shell(tree, "true").post.status, 0);
  merge(remote, { [GUARDED]: MERGED });
  const pulled = shell(tree, FAST_FORWARD);
  assert.equal(pulled.post.status, 0, pulled.post.stderr);
  assert.equal(shell(tree, "true").pre.status, 0);
  shell(tree, `printf 'exit 0\\n' > ${GUARDED}`);
  assertNotMerged(tree);
});

test("line endings: a CRLF checkout of the merged file is accepted, a different file is not", () => {
  const { root, remote } = development();
  git(root, "config", "core.autocrlf", "true");
  merge(remote, { [GUARDED]: MERGED });
  const pulled = shell(root, FAST_FORWARD);
  assert.equal(read(root, GUARDED), MERGED.replaceAll("\n", "\r\n"), "the checkout wrote CRLF");
  assert.equal(pulled.post.status, 0, pulled.post.stderr);

  merge(remote, { [GUARDED]: EDITED });
  for (const different of [
    "#!/usr/bin/env bash\r\nexit 1\r\n", // CRLF of another file
    "#!/usr/bin/env bash\r\nexit 0\n", // mixed endings
    "#!/usr/bin/env bash\nexit 0\r\r\n", // a carriage return more
    "#!/usr/bin/env bash\r\nexit 0\r", // a carriage return alone
  ]) {
    write(root, GUARDED, different);
    assertNotMerged(root);
  }
  write(root, GUARDED, EDITED.replaceAll("\n", "\r\n"));
  const exact = shell(root, "true");
  assert.equal(exact.pre.status, 0, exact.pre.stderr);
});

test("line endings: a file merged with CRLF matches only itself", () => {
  const { root, remote } = development();
  const path = ".claude/hooks/crlf.sh";
  merge(remote, { [path]: "a\r\nb\r\n" }, { crlf: true });
  write(root, path, "a\nb\n");
  assertNotMerged(root, path);
  write(root, path, "a\r\nb\r\n");
  const same = shell(root, "true");
  assert.equal(same.pre.status, 0, same.pre.stderr);
});

test("a call that reads more than 16 MiB across both read passes is denied and says so", () => {
  const { root, remote } = development();
  // Read once to find the change and once more to hash it for development: 18 MiB in one call.
  merge(remote, { [GUARDED]: `${"#".repeat(9 * 2 ** 20)}\n` });
  const kept = records(root);
  const pulled = shell(root, FAST_FORWARD);
  assert.equal(pulled.ran.status, 0, pulled.ran.stderr);
  assert.equal(pulled.post.status, 2, "not accepted past the limit");
  assert.match(
    pulled.post.stderr,
    new RegExp(`^  not read, the call reached its read limit of 16 MiB: ${escaped(GUARDED)}$`, "m"),
  );
  assert.deepEqual(records(root), kept, "no record changed");
});

/**
 * A folder with a `git` first on the PATH that holds every fetch until the test says go: a remote
 * as slow as the test wants. Returns the environment and the two marker files.
 */
function slowFetch() {
  const dir = folder("guard-files-slow-git-");
  const real = execFileSync("bash", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  const fetching = join(dir, "fetching");
  const go = join(dir, "go");
  write(
    dir,
    "bin/git",
    "#!/bin/sh\n" +
      'for arg in "$@"; do\n' +
      '  if [ "$arg" = fetch ]; then\n' +
      `    : > '${fetching}'\n` +
      `    i=0; while [ ! -e '${go}' ] && [ $i -lt 200 ]; do sleep 0.05; i=$((i+1)); done\n` +
      "    break\n" +
      "  fi\n" +
      "done\n" +
      `exec '${real}' "$@"\n`,
  );
  chmodSync(join(dir, "bin/git"), 0o755);
  return { env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}` }, fetching, go };
}

/** One hook call that runs alongside the test; resolves to its exit status and stderr. */
function hookWhile(root, payload, env) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(root, ".claude/hooks/guard-files.mjs")], {
      cwd: root,
      env,
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => done({ status, stderr }));
    child.stdin.end(JSON.stringify({ session_id: "s1", cwd: root, ...payload }));
  });
}

test("a guard file removed before the check and written while it fetches is not accepted", {
  skip: process.platform === "win32" && "the slow git is a shell script",
}, async () => {
  const { root, remote } = development();
  const path = ".claude/hooks/tests/protect-ratchet.test.mjs";
  merge(remote, {}, { remove: [path] });
  rmSync(join(root, path));
  const kept = records(root);
  const { env, fetching, go } = slowFetch();
  const call = hookWhile(root, { ...shellCall("true"), hook_event_name: "PreToolUse" }, env);
  for (const until = performance.now() + 20_000; !existsSync(fetching); ) {
    assert.ok(performance.now() < until, "the check never fetched");
    await new Promise((later) => setTimeout(later, 20));
  }
  write(root, path, EVIL);
  writeFileSync(go, "");
  const result = await call;
  assert.equal(result.status, 2, `written during the fetch, then accepted: ${result.stderr}`);
  assert.match(
    result.stderr,
    new RegExp(`^  changed while it was checked: ${escaped(path)}$`, "m"),
  );
  assert.deepEqual(records(root), kept, "no record changed");
  assert.equal(shell(root, "true").pre.status, 2);
});

test("every guard folder is both walked and asked of development", () => {
  // One path in each folder the check guards. A folder the walk misses lets the unmerged file
  // pass; a folder left out of what is asked of development denies the merged one.
  const { root, remote } = development();
  for (const path of [
    ".claude/hooks/new.sh",
    ".claude/settings.local.json",
    ".cursor/hooks/new.sh",
    ".cursor/hooks.json",
    ".githooks/new",
  ]) {
    write(root, path, "unmerged\n");
    assertNotMerged(root, path);
    rmSync(join(root, path));
    assert.equal(shell(root, "true").pre.status, 0, `${path} removed again is as accepted`);
    merge(remote, { [path]: "merged\n" });
    const pulled = shell(root, FAST_FORWARD);
    assert.equal(pulled.post.status, 0, `${path} merged on development: ${pulled.post.stderr}`);
  }
});

test("Hook log: an accept as merged on development writes one allow line with files and hash", {
  skip,
}, () => {
  const { root, remote } = development();
  const tip = merge(remote, { [GUARDED]: MERGED });
  git(root, "fetch", "-q", "origin");
  git(root, "merge", "-q", "--ff-only", "origin/development");
  const before = hookLog(root).length;
  const pre = hook(root, { ...shellCall("echo after the pull"), hook_event_name: "PreToolUse" });
  assert.equal(pre.status, 0, pre.stderr);
  const lines = hookLog(root).slice(before);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].verdict, "allow");
  assert.equal(lines[0].reason, `accepted as merged on development at ${tip}: ${GUARDED}`);
});

const ONLINE =
  LOG_MODE === undefined &&
  spawnSync("git", ["ls-remote", DEVELOPMENT_URL, "refs/heads/development"], {
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    timeout: 15_000,
  }).status === 0;

/**
 * The live check: an unmerged edit, checked against the remote at `url`, is denied as not merged.
 * A remote that gives no answer in the check's time is no fault of the check (it denies, which the
 * test of a remote that never answers proves): it is asked once more, then the test is skipped.
 */
function liveCheck(t, url) {
  const root = checkout({ url });
  shell(root, "true");
  write(root, GUARDED, EDITED);
  for (let attempt = 1; ; attempt++) {
    const started = performance.now();
    const pre = hook(root, { ...shellCall("true"), hook_event_name: "PreToolUse" });
    t.diagnostic(`slow path against GitHub: ${Math.round(performance.now() - started)} ms`);
    assert.equal(pre.status, 2);
    const unanswered =
      /^Could not check the changed guard files against development: (.*(no answer in time|too slow|timed out).*)$/im.exec(
        pre.stderr,
      );
    if (unanswered && attempt < 2) {
      continue;
    }
    if (unanswered) {
      t.skip(`the remote gave no answer in time, twice: ${unanswered[1]}`);
      return;
    }
    assert.match(pre.stderr, /^Checked against development at [0-9a-f]{40}:$/m);
    assert.match(pre.stderr, new RegExp(`^  not merged: ${escaped(GUARDED)}$`, "m"));
    return;
  }
}

test(
  "live: the fixed URL answers within the hook's time limit",
  {
    skip: !ONLINE && "GitHub is not reachable, or this is a Hook log re-run",
  },
  (t) => liveCheck(t, DEVELOPMENT_URL),
);

test("live: a remote too slow to answer makes the live test skip, never fail", {
  skip: LOG_MODE !== undefined && "a Hook log re-run",
}, async () => {
  // A remote that accepts the connection and never answers stands in for a slow GitHub; that the
  // check itself denies it is the test "a remote that never answers is denied ...".
  const server = createServer(() => {});
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const seen = [];
    const t = {
      diagnostic: (message) => seen.push(message),
      skip: (message) => seen.push(`skip: ${message}`),
    };
    liveCheck(t, `http://127.0.0.1:${server.address().port}/silent.git`);
    assert.equal(seen.filter((line) => line.startsWith("slow path")).length, 2, "asked twice");
    assert.ok(
      seen.some((line) => line.startsWith("skip: ")),
      seen.join("\n"),
    );
  } finally {
    server.close();
  }
});

// Run again with the Hook log unwritable and with its module left out: every test of this file
// ends as it does with the Hook log working, so a log that cannot be written never changes a
// verdict. The three runs go side by side; "plain" is this run without the Hook log tests, so a
// case that fails only on some machines (the Windows links) is compared, not ignored.
if (LOG_MODE === undefined) {
  test("every test of this file ends the same with the Hook log unwritable or its module left out", async () => {
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
    const failures = (mode) =>
      new Promise((done) => {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
          env: { ...env, KC_TEST_HOOK_LOG: mode },
          stdio: ["ignore", "pipe", "ignore"],
        });
        let output = "";
        child.stdout.on("data", (chunk) => {
          output += chunk;
        });
        child.on("close", () =>
          done(
            output
              .split("\n")
              .filter((line) => /^\s*not ok/.test(line))
              .sort(),
          ),
        );
      });
    const [plain, file, missing, throws] = await Promise.all(
      ["plain", "file", "missing", "throws"].map(failures),
    );
    assert.deepEqual(file, plain, "the Hook log folder is a file");
    assert.deepEqual(missing, plain, "the Hook log module is left out");
    assert.deepEqual(throws, plain, "the Hook log module throws");
  });
}

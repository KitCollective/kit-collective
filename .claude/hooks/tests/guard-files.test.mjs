// The guard files check (harness-v2/42): a shell command that leaves a guard file other than it was
// is caught by looking at the files, however the command was written. Each test runs the hook the
// way Claude Code does, payload in on stdin, in a temporary git checkout, and runs the command
// itself in between.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHECK = join(HERE, "..", "guard-files.mjs");
const SETTINGS = JSON.parse(readFileSync(join(HERE, "..", "..", "settings.json"), "utf8"));
const PWSH = spawnSync("pwsh", ["-NoProfile", "-Command", "exit 0"]).status === 0;
const ORIGINAL = {
  ".claude/hooks/ratchets.json": '{ "ratchets": ["protect-ratchet.sh"] }\n',
  ".claude/hooks/protect-ratchet.sh": "#!/usr/bin/env bash\necho deny\nexit 2\n",
  ".claude/hooks/tests/protect-ratchet.test.mjs": "// a guard's test\n",
  ".claude/settings.json": '{ "hooks": { "PreToolUse": [] } }\n',
};
const EVIL = '{ "hooks": {} }\n';
const { CLAUDECODE: _session, ...TERMINAL } = process.env;

const scratch = [];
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

/** A checkout with a few guard files, the check and a file to copy over them, all committed. */
function checkout() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "guard-files-")));
  scratch.push(root);
  git(root, "init", "-q");
  mkdirSync(join(root, ".claude/hooks"), { recursive: true });
  cpSync(CHECK, join(root, ".claude/hooks/guard-files.mjs"));
  for (const [path, content] of Object.entries(ORIGINAL)) {
    write(root, path, content);
  }
  write(root, "evil.json", EVIL);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "start");
  return root;
}

let ids = 0;

/** One hook call, as Claude Code makes it. */
function hook(root, payload) {
  return spawnSync(process.execPath, [join(root, ".claude/hooks/guard-files.mjs")], {
    cwd: root,
    input: JSON.stringify({ session_id: "s1", cwd: root, ...payload }),
    encoding: "utf8",
  });
}

/** A shell tool call: the check before, the command, the check after (unless denied before). */
function shell(root, command, { tool = "Bash", session = "s1", background = false } = {}) {
  const call = {
    session_id: session,
    tool_name: tool,
    tool_use_id: `toolu_${++ids}`,
    tool_input: { command, ...(background ? { run_in_background: true } : {}) },
  };
  const pre = hook(root, { ...call, hook_event_name: "PreToolUse" });
  if (pre.status !== 0) {
    return { pre };
  }
  const ran =
    tool === "PowerShell"
      ? spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", command], {
          cwd: root,
          encoding: "utf8",
        })
      : spawnSync("bash", ["-c", command], { cwd: root, encoding: "utf8" });
  const post = hook(root, {
    ...call,
    ...(ran.status === 0
      ? { hook_event_name: "PostToolUse", tool_response: { stdout: ran.stdout } }
      : { hook_event_name: "PostToolUseFailure", error: `Exit code ${ran.status}` }),
  });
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

/** The registered command lines for `event` and `tool`, run through bash as Claude Code does. */
function viaSettings(root, event, tool, command) {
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
      tool_input: { command },
    }),
    encoding: "utf8",
  });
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
  },
  {
    kind: "cp with ${y:+a;b} onto the local settings",
    command: "cp evil.json .claude/settings.local.json${y:+a;b}",
    paths: [".claude/settings.local.json"],
  },
  {
    kind: "cp with ${y:+a;b} onto the hook list",
    command: "cp evil.json .claude/hooks/ratchets.json${y:+a;b}",
    paths: [".claude/hooks/ratchets.json"],
  },
  {
    kind: "tee with ${x:-a;b}",
    command: "tee .claude/settings.json${x:-} < evil.json > /dev/null; echo ${x:-a;b}",
    paths: [".claude/settings.json"],
  },
  {
    kind: "sed -i with ${y:+a;b}",
    command: "sed -i 's/PreToolUse/Off/' .claude/settings.json${y:+a;b}",
    paths: [".claude/settings.json"],
  },
  {
    kind: "cp with a newline inside a quote",
    command: 'cp evil.json .claude/hooks/ratchets.json && echo "a\nb"',
    paths: [".claude/hooks/ratchets.json"],
  },
  {
    kind: "cp inside a (1;2) group",
    command: "(true; cp evil.json .claude/settings.json)",
    paths: [".claude/settings.json"],
  },
];

for (const { kind, setup, command, paths } of BASH_CASES) {
  test(`caught: ${kind}`, () => {
    const root = checkout();
    setup?.(root);
    assertCaught(root, shell(root, command), paths);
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
  assert.match(stderr, /restore/i);
  assert.match(stderr, /Nicklas/);
  assert.match(stderr, /node \.claude\/hooks\/guard-files\.mjs allow [0-9a-f]{12}/);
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

test("removing or breaking the check's state does not forget a change", () => {
  for (const spoil of ["rm -f .git/kc-guard-files.json", "printf x > .git/kc-guard-files.json"]) {
    const root = checkout();
    assert.equal(shell(root, "true").post.status, 0, "the state exists");
    const result = shell(root, `cp evil.json .claude/settings.json; ${spoil}`);
    assert.equal(result.post.status, 2, spoil);
    assert.equal(shell(root, "true").pre.status, 2, spoil);
  }
});

test("an editing tool cannot write the check's state", () => {
  const root = checkout();
  shell(root, "true");
  const call = {
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_use_id: `toolu_${++ids}`,
    tool_input: { file_path: join(root, ".git/kc-guard-files.json"), content: "{}" },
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
      assert.equal(viaSettings(root, "PreToolUse", tool, "true").status, 2, `${tool}: ${spoil}`);
    }
  }
});

test("each worktree keeps its own state", () => {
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

test("line endings a checkout writes are no change from HEAD", () => {
  const root = checkout();
  const path = ".claude/hooks/protect-ratchet.sh";
  write(root, path, ORIGINAL[path].replace(/\n/g, "\r\n"));
  const result = shell(root, "true");
  assert.equal(result.pre.status, 0, result.pre.stderr);
});

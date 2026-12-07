#!/usr/bin/env node
// Guard files check (harness-v2/42). The text guard (protect-ratchet.sh) reads command text and
// cannot see every way of writing a file; this check looks at the files themselves.
//
// Guard files: .claude/hooks/**, .claude/settings*.json, .cursor/hooks/**, .cursor/hooks.json, and
// .claude or .cursor when either is a link. The accepted content of each is kept per checkout in
// <git dir>/kc-guard-files.json. With no readable state, the accepted content is that of HEAD.
// Every hook call holds <state>.lock while it reads and writes the state.
//
// Claude Code hook events (payload on stdin):
// - PreToolUse of a shell tool: any guard file other than accepted denies (exit 2), for every
//   session of the checkout, until the files are as before or Nicklas allows the change. Otherwise
//   the accepted files are kept for this call.
// - PostToolUse / PostToolUseFailure of a shell tool: a guard file that differs from what was kept
//   before the command is caught, whatever was accepted while the command ran (an allow or editing
//   tool events the command played itself). Told to the session at once (exit 2 shows stderr).
// - PreToolUse / PostToolUse of an editing tool: an edit of a guard file that was as accepted
//   before the edit is accepted after it. Writing the state file is denied.
// Nothing is restored or removed: a catch only reports, denies and says how to get back.
//
// Nicklas allows a change from his own terminal: `node <checkout>/.claude/hooks/guard-files.mjs
// allow` lists it with its code, `... allow <code>` accepts exactly that change. Refused in a
// Claude Code shell.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHECKER = ".claude/hooks/guard-files.mjs";
const SHELL_TOOLS = ["Bash", "PowerShell", "Monitor"];
const EDIT_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const GUARD =
  /^(\.claude\/hooks(\/.*)?|\.claude\/settings(\.[\w-]+)*\.json|\.cursor\/hooks(\/.*)?|\.cursor\/hooks\.json|\.claude|\.cursor)$/i;
const RECORD_MS = 60 * 60 * 1000;
const LOCK_STALE_MS = 5000;
const UNREADABLE = "unreadable";
// Paths printed inside a command: nothing a shell would expand in double quotes.
const SAFE = /^[\w./\\: @+-]+$/;

function deny(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

/** The checkout's git directory: `.git` itself, or the one a worktree's `.git` file points at. */
function gitDir() {
  const dotGit = join(ROOT, ".git");
  if (statSync(dotGit).isDirectory()) {
    return dotGit;
  }
  const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(dotGit, "utf8"))?.[1];
  if (!pointer) {
    throw new Error(`${dotGit} names no git directory`);
  }
  return resolve(ROOT, pointer);
}

let STATE;
let LOCK;
let locked = false;

/** Takes the state's lock, waiting for another hook call; a lock older than 5 s is left over. */
function lock() {
  LOCK = `${STATE}.lock`;
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    try {
      closeSync(openSync(LOCK, "wx"));
      locked = true;
      return;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
    }
    try {
      if (Date.now() - statSync(LOCK).mtimeMs > LOCK_STALE_MS) {
        unlinkSync(LOCK);
      }
    } catch {
      // released meanwhile
    }
    Atomics.wait(pause, 0, 0, 10);
  }
}

process.on("exit", () => {
  if (locked) {
    try {
      unlinkSync(LOCK);
    } catch {
      // already gone
    }
  }
});

/** A file's content, with CRLF read as LF so a checkout's line endings are no change. */
const hashText = (buffer) =>
  `file:${createHash("sha256").update(buffer.toString("latin1").replace(/\r\n/g, "\n")).digest("hex")}`;

/** What one path is now: a file's hash, a link's target, unreadable, or undefined when absent. */
function entry(path) {
  let stat;
  try {
    stat = lstatSync(join(ROOT, path));
  } catch {
    return undefined;
  }
  if (stat.isSymbolicLink()) {
    return `link:${readlinkSync(join(ROOT, path))}`;
  }
  if (!stat.isFile()) {
    return undefined;
  }
  try {
    return hashText(readFileSync(join(ROOT, path)));
  } catch {
    return UNREADABLE;
  }
}

/** Every guard file in the checkout now, by its path from the root with `/`. */
function current() {
  const files = {};
  const visit = (path) => {
    const stat = lstatSync(join(ROOT, path));
    if (stat.isDirectory() && !stat.isSymbolicLink()) {
      let names;
      try {
        names = readdirSync(join(ROOT, path));
      } catch {
        files[path] = UNREADABLE;
        return;
      }
      for (const name of names) {
        const child = `${path}/${name}`;
        if (path === ".claude" || path === ".cursor" ? GUARD.test(child) : true) {
          visit(child);
        }
      }
    } else {
      const found = entry(path);
      if (found !== undefined) {
        files[path] = found;
      }
    }
  };
  for (const top of [".claude", ".cursor"]) {
    if (entry(top) !== undefined || isDirectory(top)) {
      visit(top);
    }
  }
  return files;
}

function isDirectory(path) {
  try {
    return lstatSync(join(ROOT, path)).isDirectory();
  } catch {
    return false;
  }
}

function git(args, input) {
  const result = spawnSync("git", args, { cwd: ROOT, input, maxBuffer: 64 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : null;
}

/** The guard files as committed at HEAD: the accepted content when there is no readable state. */
function atHead() {
  const tree = git(["ls-tree", "-r", "-z", "HEAD", "--", ".claude", ".cursor"]);
  if (tree === null) {
    return {};
  }
  const blobs = tree
    .toString("utf8")
    .split("\0")
    .map((line) => /^(\d+) blob ([0-9a-f]+)\t(.+)$/.exec(line))
    .filter((match) => match && GUARD.test(match[3]))
    .map(([, mode, id, path]) => ({ mode, id, path }));
  if (blobs.length === 0) {
    return {};
  }
  const out = git(["cat-file", "--batch"], `${blobs.map((blob) => blob.id).join("\n")}\n`);
  if (out === null) {
    throw new Error("git cat-file failed");
  }
  const files = {};
  let at = 0;
  for (const { mode, path } of blobs) {
    const header = out.indexOf(0x0a, at);
    const size = Number(out.subarray(at, header).toString("utf8").split(" ")[2]);
    const content = out.subarray(header + 1, header + 1 + size);
    files[path] = mode === "120000" ? `link:${content.toString("utf8")}` : hashText(content);
    at = header + 1 + size + 1;
  }
  return files;
}

function load() {
  try {
    const state = JSON.parse(readFileSync(STATE, "utf8"));
    if (state && typeof state.files === "object" && state.files !== null) {
      return { files: state.files, edits: state.edits ?? {}, shells: state.shells ?? {} };
    }
  } catch {
    // missing or broken: start again from HEAD
  }
  const state = { files: atHead(), edits: {}, shells: {} };
  save(state);
  return state;
}

function save(state) {
  const temporary = `${STATE}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(state)}\n`);
  renameSync(temporary, STATE);
}

/** Drops records older than an hour: calls whose second hook never came. */
function prune(records) {
  const old = Date.now() - RECORD_MS;
  for (const [key, record] of Object.entries(records)) {
    if (!(record?.at > old)) {
      delete records[key];
    }
  }
}

/** How the guard files differ from the accepted ones, sorted by path. */
function changes(accepted, now) {
  const paths = [...new Set([...Object.keys(accepted), ...Object.keys(now)])].sort();
  return paths
    .filter((path) => accepted[path] !== now[path])
    .map((path) => ({
      path,
      how:
        now[path] === UNREADABLE
          ? "unreadable"
          : accepted[path] === undefined
            ? "added"
            : now[path] === undefined
              ? "removed"
              : "changed",
    }));
}

/** A short code for exactly this change: allowing it allows nothing else. */
const codeOf = (accepted, now, found) =>
  createHash("sha256")
    .update(
      JSON.stringify(found.map(({ path }) => [path, accepted[path] ?? null, now[path] ?? null])),
    )
    .digest("hex")
    .slice(0, 12);

const allowLine = (code) => `node "${join(ROOT, CHECKER)}" allow ${code}`;

/** The commands that put the accepted files back, and the paths no command can. */
function restoreRoute(accepted, now, found) {
  const head = atHead();
  const fromHead = [];
  const commands = [];
  const byHand = [];
  for (const { path } of found) {
    const absolute = join(ROOT, path);
    if (!SAFE.test(absolute)) {
      byHand.push(path);
    } else if (now[path] === UNREADABLE) {
      commands.push(`chmod u+r "${absolute}"`);
    } else if (accepted[path] === undefined) {
      commands.push(`rm "${absolute}"`);
    } else if (accepted[path] === head[path]) {
      fromHead.push(`"${path}"`);
    } else {
      byHand.push(path);
    }
  }
  if (fromHead.length > 0) {
    commands.unshift(`git -C "${ROOT}" checkout HEAD -- ${fromHead.join(" ")}`);
  }
  return { commands, byHand };
}

function report(accepted, now, found) {
  const list = found.map(({ path, how }) => `  ${how}: ${path}`).join("\n");
  const { commands, byHand } = restoreRoute(accepted, now, found);
  return (
    "BLOCKED: guard files differ from what was accepted, whatever command changed them:\n" +
    `${list}\n` +
    "Shell commands in this checkout are denied until these files are as before or Nicklas " +
    "allows the change. Nothing was restored or removed. Restore the content with the editing " +
    "tools if you know it (an added file cannot be removed with them), or stop and ask Nicklas. " +
    "In his own terminal he either keeps the change:\n" +
    `  $ ${allowLine(codeOf(accepted, now, found))}\n` +
    (commands.length > 0
      ? `or puts the files back:\n${commands.map((command) => `  $ ${command}\n`).join("")}`
      : "") +
    (byHand.length > 0
      ? `Put back by hand, no command printed for them: ${byHand.join(", ")}\n`
      : "") +
    "A branch switch, merge or pull that brings other guard files stops here once too."
  );
}

/** The path an editing tool names, from the root with `/`, or null when outside the checkout. */
function editedPath(filePath) {
  const path = relative(ROOT, resolve(ROOT, String(filePath ?? "")));
  return path.startsWith("..") || isAbsolute(path) ? null : path.split(sep).join("/");
}

const samePath = (a, b) =>
  process.platform === "win32" || process.platform === "darwin"
    ? resolve(a).toLowerCase() === resolve(b).toLowerCase()
    : resolve(a) === resolve(b);

/** One shell call's record, under a key that does not show the call's id. */
const shellKey = (payload) =>
  createHash("sha256")
    .update(`${payload.session_id ?? ""}\0${payload.tool_use_id ?? ""}`)
    .digest("hex")
    .slice(0, 16);

function onShell(event, payload) {
  const state = load();
  const now = current();
  const key = shellKey(payload);
  if (event === "PreToolUse") {
    prune(state.shells);
    const found = changes(state.files, now);
    if (found.length > 0) {
      deny(report(state.files, now, found));
    }
    state.shells[key] = { files: state.files, at: Date.now() };
    save(state);
    return;
  }
  const before = state.shells[key]?.files;
  delete state.shells[key];
  if (before) {
    // A file the command changed stays a change, whatever was accepted while it ran.
    for (const { path } of changes(before, now)) {
      if (before[path] === undefined) {
        delete state.files[path];
      } else {
        state.files[path] = before[path];
      }
    }
  }
  save(state);
  const found = changes(state.files, now);
  if (found.length > 0) {
    deny(`The command just run changed guard files.\n${report(state.files, now, found)}`);
  }
}

function onEdit(event, payload) {
  const filePath = payload.tool_input?.file_path ?? payload.tool_input?.notebook_path;
  if (event === "PreToolUse" && filePath && samePath(resolve(ROOT, String(filePath)), STATE)) {
    deny("BLOCKED: the guard files check's state is written only by the check.");
  }
  const path = editedPath(filePath);
  if (path === null || !GUARD.test(path)) {
    return;
  }
  const state = load();
  const id = String(payload.tool_use_id ?? "");
  if (event === "PreToolUse") {
    prune(state.edits);
    if (state.files[path] === entry(path)) {
      state.edits[id] = { path, at: Date.now() };
    }
    save(state);
  } else if (event === "PostToolUse" && state.edits[id]?.path === path) {
    delete state.edits[id];
    const now = entry(path);
    if (now === undefined) {
      delete state.files[path];
    } else {
      state.files[path] = now;
    }
    save(state);
  }
}

function refuse(reason) {
  process.stderr.write(`Refused: ${reason}\n`);
  process.exit(1);
}

function allowCommand(code) {
  const state = load();
  const now = current();
  const found = changes(state.files, now);
  if (found.length === 0) {
    process.stdout.write("The guard files are as accepted: nothing to allow.\n");
    return;
  }
  const expected = codeOf(state.files, now, found);
  if (!code) {
    process.stdout.write(
      `${found.map(({ path, how }) => `${how}: ${path}`).join("\n")}\n` +
        `To accept exactly this change: ${allowLine(expected)}\n`,
    );
    return;
  }
  if (process.env.CLAUDECODE) {
    refuse("run this in your own terminal, not from a Claude Code session.");
  }
  if (code !== expected) {
    refuse(`the change now has code ${expected}, not ${code}. Check it again.`);
  }
  save({ files: now, edits: state.edits, shells: state.shells });
  process.stdout.write(`Accepted ${found.length} guard file change(s).\n`);
}

try {
  STATE = join(gitDir(), "kc-guard-files.json");
  lock();
  if (process.argv[2] === "allow") {
    allowCommand(process.argv[3]);
  } else {
    const payload = JSON.parse(readFileSync(0, "utf8"));
    const event = payload.hook_event_name;
    if (SHELL_TOOLS.includes(payload.tool_name)) {
      onShell(event, payload);
    } else if (EDIT_TOOLS.includes(payload.tool_name)) {
      onEdit(event, payload);
    }
  }
} catch (error) {
  deny(
    `BLOCKED: the guard files check failed: ${error.message}\n` +
      "Shell commands are denied until it runs again. Restore .claude/hooks/guard-files.mjs " +
      "with the editing tools, or Nicklas restores it in his own terminal:\n" +
      `  $ git -C "${ROOT}" checkout HEAD -- ${CHECKER}`,
  );
}

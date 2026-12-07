#!/usr/bin/env node
// Guard files check (harness-v2/42). The text guard (protect-ratchet.sh) reads command text and
// cannot see every way of writing a file; this check looks at the files themselves.
//
// Guard files: .claude/hooks/**, .claude/settings*.json, .cursor/hooks/**, .cursor/hooks.json, and
// .claude or .cursor when either is a link. The accepted content of each is kept per checkout in
// <git dir>/kc-guard-files.json. With no readable state, the accepted content is that of HEAD.
//
// Claude Code hook events (payload on stdin):
// - PreToolUse of a shell tool: any guard file other than accepted denies (exit 2), for every
//   session of the checkout, until the files are as before or Nicklas allows the change.
// - PostToolUse / PostToolUseFailure of a shell tool: the same comparison, told to the session at
//   once (exit 2 shows stderr to Claude).
// - PreToolUse / PostToolUse of an editing tool: an edit of a guard file that was as accepted
//   before the edit is accepted after it. Writing the state file is denied.
// Nothing is restored or removed: a catch only reports and denies.
//
// Nicklas allows a change from his own terminal: `node .claude/hooks/guard-files.mjs allow` lists
// it with its code, `... allow <code>` accepts exactly that change. Refused in a Claude Code shell.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SHELL_TOOLS = ["Bash", "PowerShell", "Monitor"];
const EDIT_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const GUARD =
  /^(\.claude\/hooks(\/.*)?|\.claude\/settings(\.[\w-]+)*\.json|\.cursor\/hooks(\/.*)?|\.cursor\/hooks\.json|\.claude|\.cursor)$/i;
const EDIT_RECORD_MS = 60 * 60 * 1000;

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

/** A file's content, with CRLF read as LF so a checkout's line endings are no change. */
const hashText = (buffer) =>
  `file:${createHash("sha256").update(buffer.toString("latin1").replace(/\r\n/g, "\n")).digest("hex")}`;

/** What one path is now: a file's hash, a link's target, or undefined when absent. */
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
  return stat.isFile() ? hashText(readFileSync(join(ROOT, path))) : undefined;
}

/** Every guard file in the checkout now, by its path from the root with `/`. */
function current() {
  const files = {};
  const visit = (path) => {
    const stat = lstatSync(join(ROOT, path));
    if (stat.isDirectory() && !stat.isSymbolicLink()) {
      for (const name of readdirSync(join(ROOT, path))) {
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
      return { files: state.files, edits: state.edits ?? {} };
    }
  } catch {
    // missing or broken: start again from HEAD
  }
  const state = { files: atHead(), edits: {} };
  save(state);
  return state;
}

function save(state) {
  const temporary = `${STATE}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(state)}\n`);
  renameSync(temporary, STATE);
}

/** How the guard files differ from the accepted ones, sorted by path. */
function changes(accepted, now) {
  const paths = [...new Set([...Object.keys(accepted), ...Object.keys(now)])].sort();
  return paths
    .filter((path) => accepted[path] !== now[path])
    .map((path) => ({
      path,
      how: accepted[path] === undefined ? "added" : now[path] === undefined ? "removed" : "changed",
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

function report(accepted, now, found) {
  const list = found.map(({ path, how }) => `  ${how}: ${path}`).join("\n");
  return (
    "BLOCKED: guard files differ from what was accepted, whatever command changed them:\n" +
    `${list}\n` +
    "Shell commands in this checkout are denied until these files are as before or Nicklas " +
    "allows the change. Nothing was restored or removed. Restore the content with the editing " +
    "tools if you know it, or stop and ask Nicklas: to keep the change he runs " +
    `\`node .claude/hooks/guard-files.mjs allow ${codeOf(accepted, now, found)}\` in his own ` +
    "terminal. A branch switch, merge or pull that brings other guard files stops here once too."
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

function onShell(event) {
  const state = load();
  const now = current();
  const found = changes(state.files, now);
  if (found.length > 0) {
    deny(
      event === "PreToolUse"
        ? report(state.files, now, found)
        : `The command just run changed guard files.\n${report(state.files, now, found)}`,
    );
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
    const old = Date.now() - EDIT_RECORD_MS;
    for (const [key, record] of Object.entries(state.edits)) {
      if (!(record?.at > old)) {
        delete state.edits[key];
      }
    }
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
        `To accept exactly this change: node .claude/hooks/guard-files.mjs allow ${expected}\n`,
    );
    return;
  }
  if (process.env.CLAUDECODE) {
    refuse("run this in your own terminal, not from a Claude Code session.");
  }
  if (code !== expected) {
    refuse(`the change now has code ${expected}, not ${code}. Check it again.`);
  }
  save({ files: now, edits: state.edits });
  process.stdout.write(`Accepted ${found.length} guard file change(s).\n`);
}

try {
  STATE = join(gitDir(), "kc-guard-files.json");
  if (process.argv[2] === "allow") {
    allowCommand(process.argv[3]);
  } else {
    const payload = JSON.parse(readFileSync(0, "utf8"));
    const event = payload.hook_event_name;
    if (SHELL_TOOLS.includes(payload.tool_name)) {
      onShell(event);
    } else if (EDIT_TOOLS.includes(payload.tool_name)) {
      onEdit(event, payload);
    }
  }
} catch (error) {
  deny(`Guard files check failed: ${error.message}`);
}

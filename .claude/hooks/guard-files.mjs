#!/usr/bin/env node
// Guard files check (harness-v2/42). The text guard (protect-ratchet.sh) reads command text and
// cannot see every way of writing a file; this check looks at the files themselves.
//
// Guard files: .claude/hooks/**, .claude/settings*.json, .cursor/hooks/**, .cursor/hooks.json, and
// .claude or .cursor when either is a link. The accepted content of each is one record in
// <git dir>/kc-guard-files/, replaced by an atomic rename, so calls running at once need no lock.
// The first call of a checkout accepts the files as they are, byte for byte, unless one is
// unreadable: that is reported, and the first call after it is readable accepts them. A link is
// followed: its target and what is behind it are compared. Only regular files are read, and none is
// waited on: anything else where a file is expected, or a folder reached twice, is reported.
//
// Claude Code hook events (payload on stdin):
// - PreToolUse, PostToolUse and PostToolUseFailure of a shell tool: a guard file other than
//   accepted, or a check that cannot compare, denies (exit 2), in every session of the checkout,
//   until the files are as accepted or Nicklas allows the change.
// - PreToolUse / PostToolUse of an editing tool: an edit of a guard file that was as accepted just
//   before it is accepted after it, whichever spelling of the checkout's path the tool uses.
//   Writing the check's records is denied; nothing else is.
// Nothing is restored or removed.
//
// Not caught: the session runs as the OS user that owns these records and this file, so a command
// that acts on the check's own records or entry points can mark its own change accepted. A command
// that writes a guard file while an editing tool edits it, between the tool's write and its
// after-hook, has its change accepted with the edit.
//
// Nicklas allows a change from his own terminal: `node <checkout>/.claude/hooks/guard-files.mjs
// allow` lists it with its code, `... allow <code>` accepts exactly that change. Refused in a
// Claude Code shell.
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const CHECKER = join(ROOT, ".claude/hooks/guard-files.mjs");
const SHELL_TOOLS = ["Bash", "PowerShell", "Monitor"];
const EDIT_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const GUARD =
  /^(\.claude\/hooks(\/.*)?|\.claude\/settings(\.[\w-]+)*\.json|\.cursor\/hooks(\/.*)?|\.cursor\/hooks\.json|\.claude|\.cursor)$/i;
const UNREADABLE = "unreadable";
// A path printed inside a command: nothing a shell expands in double quotes.
const SAFE = /^[\w./\\: @+-]+$/;
const { O_RDONLY, O_NONBLOCK = 0, O_NOFOLLOW = 0 } = constants;

let GIT;
let RECORDS;
let EDITS;

function deny(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

const sha = (data) => createHash("sha256").update(data).digest("hex");

/** A regular file's bytes. Anything else (pipe, device, folder, unfollowed link) fails at once. */
function readRegular(path, follow = false) {
  const fd = openSync(path, O_RDONLY | O_NONBLOCK | (follow ? 0 : O_NOFOLLOW));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) {
      throw new Error(`${path} is not a regular file`);
    }
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** Writes `text` to `target` by an atomic rename, never through what is already there. */
function put(target, text) {
  const temporary = join(GIT, `kc-guard-files.${randomBytes(6).toString("hex")}.tmp`);
  writeFileSync(temporary, text, { flag: "wx" });
  renameSync(temporary, target);
}

/** The checkout's git directory: `.git` itself, or the one a worktree's `.git` file points at. */
function gitDir() {
  const dotGit = join(ROOT, ".git");
  if (statSync(dotGit).isDirectory()) {
    return dotGit;
  }
  const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(readRegular(dotGit).toString("utf8"))?.[1];
  if (!pointer) {
    throw new Error(`${dotGit} names no git directory`);
  }
  return resolve(ROOT, pointer);
}

/** A link's target as a value, or "" for anything else. */
const linkOf = (absolute) =>
  lstatSync(absolute).isSymbolicLink() ? `link:${readlinkSync(absolute)}` : "";

/**
 * What one path that is not a folder is now: a file's hash, a link's target and the hash of the
 * file behind it, a link to nothing, or unreadable.
 */
function entry(path) {
  const absolute = join(ROOT, path);
  try {
    const link = linkOf(absolute);
    let data;
    try {
      data = readRegular(absolute, link !== "");
    } catch (error) {
      if (link !== "" && error.code === "ENOENT") {
        return link;
      }
      throw error;
    }
    return `${link && `${link} `}file:${sha(data.toString("latin1"))}`;
  } catch (error) {
    return error.code === "ENOENT" ? undefined : UNREADABLE;
  }
}

/** Every guard file in the checkout now, by its path from the root with `/`. */
function current() {
  const files = {};
  const folders = new Set();
  const visit = (path) => {
    const absolute = join(ROOT, path);
    let names;
    try {
      const link = linkOf(absolute);
      const stat = statSync(absolute);
      if (!stat.isDirectory()) {
        files[path] = entry(path);
        return;
      }
      const folder = `${stat.dev}:${stat.ino}`;
      if (folders.has(folder)) {
        files[path] = UNREADABLE; // a folder reached twice, as through a loop
        return;
      }
      folders.add(folder);
      if (link !== "") {
        files[path] = link;
      }
      names = readdirSync(absolute).sort();
    } catch (error) {
      if (error.code !== "ENOENT") {
        files[path] = UNREADABLE;
      } else {
        const value = entry(path); // a link to nothing, or nothing
        if (value !== undefined) {
          files[path] = value;
        }
      }
      return;
    }
    for (const name of names) {
      const child = `${path}/${name}`;
      if ((path !== ".claude" && path !== ".cursor") || GUARD.test(child)) {
        visit(child);
      }
    }
  };
  visit(".claude");
  visit(".cursor");
  return files;
}

const recordName = (path) => sha(path).slice(0, 32);

/** Accepts `value` for `path`; undefined accepts it absent. */
function keep(path, value) {
  const target = join(RECORDS, recordName(path));
  if (value === undefined) {
    rmSync(target, { force: true });
  } else {
    put(target, JSON.stringify([path, value]));
  }
}

/** Whether the first call of the checkout has accepted the guard files. */
function started() {
  try {
    lstatSync(RECORDS);
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
    return false;
  }
}

/** The first call of a checkout accepts the guard files as they are. */
function start(files) {
  const temporary = `${RECORDS}.${randomBytes(6).toString("hex")}`;
  mkdirSync(temporary);
  for (const [path, value] of Object.entries(files)) {
    put(join(temporary, recordName(path)), JSON.stringify([path, value]));
  }
  try {
    renameSync(temporary, RECORDS);
  } catch (error) {
    rmSync(temporary, { recursive: true, force: true });
    if (!["EEXIST", "ENOTEMPTY", "EPERM"].includes(error.code)) {
      throw error;
    }
  }
}

/**
 * The accepted guard files, from their records. Before the first acceptance, the files as they
 * are, without the unreadable ones: those are reported and nothing is accepted.
 */
function accepted() {
  if (!started()) {
    const now = current();
    const readable = Object.entries(now).filter(([, value]) => value !== UNREADABLE);
    if (readable.length < Object.keys(now).length) {
      return Object.fromEntries(readable);
    }
    start(now);
  }
  const files = {};
  for (const name of readdirSync(RECORDS)) {
    let record;
    try {
      record = JSON.parse(readRegular(join(RECORDS, name)).toString("utf8"));
    } catch (error) {
      if (error.code === "ENOENT") {
        continue; // accepted as removed meanwhile
      }
    }
    const [path, value] = Array.isArray(record) ? record : [];
    if (typeof path !== "string" || typeof value !== "string" || recordName(path) !== name) {
      throw new Error(`${join(RECORDS, name)} is not a record of the check`);
    }
    files[path] = value;
  }
  return files;
}

/** How the guard files differ from the accepted ones, sorted by path. */
function changes(before, now) {
  return [...new Set([...Object.keys(before), ...Object.keys(now)])]
    .sort()
    .filter((path) => before[path] !== now[path])
    .map((path) => ({
      path,
      how:
        now[path] === UNREADABLE
          ? "unreadable"
          : before[path] === undefined
            ? "added"
            : now[path] === undefined
              ? "removed"
              : "changed",
    }));
}

/** A short code for exactly this change: allowing it allows nothing else. */
const codeOf = (before, now, found) =>
  sha(
    JSON.stringify(found.map(({ path }) => [path, before[path] ?? null, now[path] ?? null])),
  ).slice(0, 12);

/** How Nicklas runs `allow <code>`: a command where the path can be quoted, else in words. */
const allowRoute = (code) =>
  SAFE.test(CHECKER)
    ? `in his own terminal:\n  $ node "${CHECKER}" allow ${code}\n`
    : `${CHECKER} with node and the arguments "allow ${code}", in his own terminal.\n`;

function report(before, now, found) {
  return (
    "BLOCKED: guard files differ from what was accepted, whatever command changed them:\n" +
    found.map(({ path, how }) => `  ${how}: ${path}\n`).join("") +
    "Shell commands in this checkout are denied, in every session, until these files are as " +
    "accepted or Nicklas allows the change. Nothing was restored or removed.\n" +
    "To go back, write each file to its accepted content with the editing tools if you know it; " +
    "otherwise stop and ask Nicklas. An added file he removes, an unreadable one he makes " +
    "readable. No command is printed for that: the accepted content is not always the committed " +
    "one.\n" +
    `To keep the change, Nicklas runs ${allowRoute(codeOf(before, now, found))}` +
    "A branch switch, merge or pull that brings other guard files stops here once too."
  );
}

function onShell(event) {
  const before = accepted();
  const now = current();
  const found = changes(before, now);
  if (found.length > 0) {
    const lead = event === "PreToolUse" ? "" : "The command just run left guard files changed.\n";
    deny(`${lead}${report(before, now, found)}`);
  }
}

const samePath = (path) =>
  process.platform === "win32" || process.platform === "darwin" ? path.toLowerCase() : path;

/** `absolute` with the links of the part that exists resolved. */
function real(absolute) {
  let rest = "";
  for (let dir = absolute; ; dir = dirname(dir)) {
    try {
      return join(realpathSync(dir), rest);
    } catch {
      if (dirname(dir) === dir) {
        return absolute;
      }
      rest = join(basename(dir), rest);
    }
  }
}

/** `absolute` from the checkout's root with `/`, via any spelling of the root; else undefined. */
function fromRoot(absolute) {
  for (let dir = absolute; ; dir = dirname(dir)) {
    try {
      if (samePath(realpathSync(dir)) === samePath(ROOT)) {
        return relative(dir, absolute).split(sep).join("/");
      }
    } catch {
      // not there (yet)
    }
    if (dirname(dir) === dir) {
      return undefined;
    }
  }
}

/** Whether `path` is `dir` or inside it. */
function inside(path, dir) {
  const rest = relative(samePath(dir), samePath(path));
  return !rest.startsWith("..") && !isAbsolute(rest);
}

function onEdit(event, payload) {
  const filePath = payload.tool_input?.file_path ?? payload.tool_input?.notebook_path;
  if (!filePath) {
    return;
  }
  const absolute = resolve(ROOT, String(filePath));
  const spelled = real(absolute);
  if (event === "PreToolUse" && (inside(spelled, RECORDS) || inside(spelled, EDITS))) {
    deny("BLOCKED: the guard files check's records are written only by the check.");
  }
  const path = fromRoot(absolute);
  if (path === undefined || !GUARD.test(path)) {
    return;
  }
  const pending = join(EDITS, sha(String(payload.tool_use_id ?? "")).slice(0, 32));
  if (event === "PreToolUse") {
    if (accepted()[path] === entry(path) && started()) {
      mkdirSync(EDITS, { recursive: true });
      put(pending, path);
    }
  } else if (event === "PostToolUse") {
    let marked;
    try {
      marked = readRegular(pending).toString("utf8");
    } catch {
      return;
    }
    rmSync(pending, { force: true });
    if (marked === path) {
      keep(path, entry(path));
    }
  }
}

function refuse(reason) {
  process.stderr.write(`Refused: ${reason}\n`);
  process.exit(1);
}

function allowCommand(code) {
  const before = accepted();
  const now = current();
  const found = changes(before, now);
  if (found.length === 0) {
    process.stdout.write("The guard files are as accepted: nothing to allow.\n");
    return;
  }
  if (!started()) {
    refuse(
      "a guard file was unreadable at the first look, so nothing is accepted yet. Make it " +
        "readable; the next call then accepts the guard files as they are.",
    );
  }
  const expected = codeOf(before, now, found);
  if (!code) {
    process.stdout.write(
      `${found.map(({ path, how }) => `${how}: ${path}\n`).join("")}` +
        `To accept exactly this change, run ${allowRoute(expected)}`,
    );
    return;
  }
  if (process.env.CLAUDECODE) {
    refuse("run this in your own terminal, not from a Claude Code session.");
  }
  if (code !== expected) {
    refuse(`the change now has code ${expected}, not ${code}. Check it again.`);
  }
  for (const { path } of found) {
    keep(path, now[path]);
  }
  process.stdout.write(`Accepted ${found.length} guard file change(s).\n`);
}

const allowing = process.argv[2] === "allow";
let payload = {};
try {
  payload = allowing ? {} : JSON.parse(readFileSync(0, "utf8"));
  GIT = realpathSync(gitDir());
  RECORDS = join(GIT, "kc-guard-files");
  EDITS = join(GIT, "kc-guard-files-edits");
  if (allowing) {
    allowCommand(process.argv[3]);
  } else if (SHELL_TOOLS.includes(payload.tool_name)) {
    onShell(payload.hook_event_name);
  } else if (EDIT_TOOLS.includes(payload.tool_name)) {
    onEdit(payload.hook_event_name, payload);
  }
} catch (error) {
  if (allowing || EDIT_TOOLS.includes(payload.tool_name)) {
    // The editing tools are never blocked by a failure: they are how a guard file is put back.
    process.stderr.write(`The guard files check failed: ${error.message}\n`);
    process.exit(1);
  }
  deny(
    `BLOCKED: the guard files check cannot compare the guard files: ${error.message}\n` +
      "Shell commands are denied until it can. Stop and ask Nicklas. In his own terminal he puts " +
      "right or removes what this names. With the folder of the check's records removed, the " +
      "next call accepts the guard files as they are then.",
  );
}

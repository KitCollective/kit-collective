#!/usr/bin/env node
// Guard files check (harness-v2/42). The text guard (protect-ratchet.sh) reads command text and
// cannot see every way of writing a file; this check looks at the files themselves.
//
// Guard files: .claude/hooks/**, .claude/settings*.json, .cursor/hooks/**, .cursor/hooks.json,
// .githooks/** (the pre-push hook of repo-boundary/02), and .claude or .cursor when either is a
// link. The accepted content of each is one record in
// <git dir>/kc-guard-files/, replaced by an atomic rename, so calls running at once need no lock.
// The first call of a checkout accepts the files as they are, byte for byte, unless one is
// not read: that is reported, and the first call after it is read accepts them. A link is compared
// by its target and, for a link to a file, that file's content. A link to a folder among the guard
// paths, .claude and .cursor included, is not supported: it is reported and never accepted.
// Only regular files are read, and none is waited on: anything else where a file is expected is
// reported. Each call lists at most MAX_NAMES names and reads at most MAX_BYTES: a folder or file
// past that is reported as not read, and the changed guard files are still named.
//
// Claude Code hook events (payload on stdin):
// - PreToolUse, PostToolUse and PostToolUseFailure of a shell tool: a guard file other than
//   accepted, or a check that cannot compare, denies (exit 2), in every session of the checkout,
//   until the files are as accepted or Nicklas allows the change.
// - PreToolUse / PostToolUse of an editing tool: an edit of a guard file that was as accepted just
//   before it is accepted after it, by where the file's folder really is, whatever links the tool's
//   path goes through. Writing the check's records is denied; nothing else is.
// Nothing is restored or removed.
//
// Not caught: the session runs as the OS user that owns these records and this file, so a command
// that acts on the check's own records or entry points can mark its own change accepted. A command
// that writes a guard file while an editing tool edits it, between the tool's write and its
// after-hook, has its change accepted with the edit. A guard path on a file system that does not
// answer stalls the call in the system; the hook's timeout then ends it.
//
// Nicklas allows a change from his own terminal: `node <checkout>/.claude/hooks/guard-files.mjs
// allow` lists it with its code, `... allow <code>` accepts exactly that change. Refused in a
// Claude Code shell.
//
// Every hook call writes one line to the Hook log (lib/hook-log.mjs) as it answers: allow, deny,
// or no-verdict for an error caught at the bottom, the edit tools' exit 1 included. `allow` writes
// nothing. The log is loaded apart from the other modules and changes no answer; a crash before
// the bottom's catch is not logged.
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  opendirSync,
  openSync,
  readFileSync,
  readlinkSync,
  readSync,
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
  /^(\.claude\/hooks(\/.*)?|\.claude\/settings(\.[\w-]+)*\.json|\.cursor\/hooks(\/.*)?|\.cursor\/hooks\.json|\.claude|\.cursor|\.githooks(\/.*)?)$/i;
const UNREADABLE = "unreadable";
const TOO_LARGE = "too large to read";
const TOO_MANY = "too many files to read";
const FOLDER_LINK = "a link to a folder";
const NOT_READ = [UNREADABLE, TOO_LARGE, TOO_MANY, FOLDER_LINK];
const MAX_NAMES = 2000;
const MAX_BYTES = 16 * 2 ** 20;
const SHOWN = 40;
// A path printed inside a command: nothing a shell expands in double quotes.
const SAFE = /^[\w./\\: @+-]+$/;
const { O_RDONLY, O_NONBLOCK = 0, O_NOFOLLOW = 0 } = constants;

let GIT;
let RECORDS;
let EDITS;
let bytesLeft = MAX_BYTES;
const allowing = process.argv[2] === "allow";
let hookLog = null;
let payload = {};

/** Writes this call's Hook log line. Never throws, and never for Nicklas's `allow` command. */
function note(verdict, reason) {
  if (allowing) {
    return;
  }
  try {
    hookLog?.record({
      ...hookLog.describe(payload),
      event: String(payload?.hook_event_name ?? ""),
      hook: "guard-files.mjs",
      verdict,
      ms: Math.round(performance.now()),
      reason,
    });
  } catch {
    // a missing or broken Hook log changes no verdict
  }
}

function deny(reason, verdict = "deny") {
  note(verdict, reason);
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

const sha = (data) => createHash("sha256").update(data).digest("hex");

const fail = (message, code) => Object.assign(new Error(message), { code });

/**
 * A regular file's bytes, charged to what this call may read. Anything else (pipe, device, folder,
 * unfollowed link) fails at once.
 */
function readRegular(path, follow = false) {
  const fd = openSync(path, O_RDONLY | O_NONBLOCK | (follow ? 0 : O_NOFOLLOW));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) {
      throw fail(`${path} is not a regular file`, stat.isDirectory() ? "EISDIR" : "EINVAL");
    }
    const chunks = [];
    let total = 0;
    for (let n = 1; n > 0; total += n) {
      if (stat.size > bytesLeft || total > bytesLeft) {
        throw fail(`${path} is more than the check reads`, "TOO_LARGE");
      }
      const chunk = Buffer.alloc(Math.min(2 ** 16, bytesLeft - total + 1));
      n = readSync(fd, chunk);
      chunks.push(chunk.subarray(0, n));
    }
    bytesLeft -= total;
    return Buffer.concat(chunks);
  } finally {
    closeSync(fd);
  }
}

/** The names in `dir`, sorted, or undefined when there are more than `limit`. */
function list(dir, limit) {
  const handle = opendirSync(dir);
  try {
    const names = [];
    for (let found = handle.readSync(); found !== null; found = handle.readSync()) {
      if (names.length === limit) {
        return undefined;
      }
      names.push(found.name);
    }
    return names.sort();
  } finally {
    handle.closeSync();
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
 * file behind it, a link to a folder or to nothing, or not read.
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
      if (link !== "" && error.code === "EISDIR") {
        return FOLDER_LINK;
      }
      throw error;
    }
    return `${link && `${link} `}file:${sha(data.toString("latin1"))}`;
  } catch (error) {
    return error.code === "ENOENT"
      ? undefined
      : error.code === "TOO_LARGE"
        ? TOO_LARGE
        : UNREADABLE;
  }
}

/**
 * Every guard file in the checkout now, by its path from the root with `/`. No link is entered. A
 * path of `known` inside a folder with too many files to read is read on its own, so its change is
 * still named.
 */
function current(known = {}) {
  const files = {};
  const unlisted = [];
  let namesLeft = MAX_NAMES;
  const read = (path) => {
    const value = entry(path);
    if (value !== undefined) {
      files[path] = value;
    }
  };
  const visit = (path, top) => {
    const absolute = join(ROOT, path);
    let names;
    try {
      if (!lstatSync(absolute).isDirectory()) {
        read(path); // a file or a link
        return;
      }
      names = list(absolute, namesLeft);
    } catch (error) {
      if (error.code !== "ENOENT") {
        files[path] = UNREADABLE;
      }
      return;
    }
    if (names === undefined) {
      files[path] = TOO_MANY;
      unlisted.push(`${path}/`);
      return;
    }
    namesLeft -= names.length;
    for (const name of names) {
      const child = `${path}/${name}`;
      if (!top || GUARD.test(child)) {
        visit(child, false);
      }
    }
  };
  visit(".claude", true);
  visit(".cursor", true);
  visit(".githooks", false);
  for (const path of Object.keys(known)) {
    if (!(path in files) && unlisted.some((folder) => path.startsWith(folder))) {
      read(path);
    }
  }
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
 * are, without those not read: they are reported and nothing is accepted.
 */
function accepted() {
  if (!started()) {
    const now = current();
    const readable = Object.entries(now).filter(([, value]) => !NOT_READ.includes(value));
    if (readable.length < Object.keys(now).length) {
      return Object.fromEntries(readable);
    }
    start(now);
  }
  const files = {};
  const names = list(RECORDS, MAX_NAMES);
  if (names === undefined) {
    throw new Error(`${RECORDS} holds more records than the check reads`);
  }
  for (const name of names) {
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
      how: NOT_READ.includes(now[path])
        ? now[path]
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

/** Whether a change holds a path that was not read, which cannot be accepted. */
const unread = (found) => found.some(({ how }) => NOT_READ.includes(how));

const NOT_READ_WAY_OUT =
  "What was not read cannot be allowed: Nicklas makes it readable, moves what is too large or has " +
  "too many files out of the guard folders, and replaces a link to a folder with a real folder, " +
  "or removes it";

function report(before, now, found) {
  // Changed and removed files first, then what was not read, then what was added.
  const rank = ({ how }) => (how === "added" ? 2 : NOT_READ.includes(how) ? 1 : 0);
  const lines = found
    .toSorted((a, b) => rank(a) - rank(b))
    .map(({ path, how }) => `  ${how}: ${path}\n`);
  const shown =
    lines.length > SHOWN
      ? [...lines.slice(0, SHOWN - 1), `  and ${lines.length - SHOWN + 1} more\n`]
      : lines;
  return (
    "BLOCKED: guard files differ from what was accepted, whatever command changed them:\n" +
    shown.join("") +
    "Shell commands in this checkout are denied, in every session, until these files are as " +
    "accepted or Nicklas allows the change. Nothing was restored or removed.\n" +
    "To go back, write each file to its accepted content with the editing tools if you know it; " +
    "otherwise stop and ask Nicklas. An added file he removes. No command is printed for that: " +
    "the accepted content is not always the committed one.\n" +
    (unread(found)
      ? `${NOT_READ_WAY_OUT}; the next shell command then names what is left.\n`
      : `To keep the change, Nicklas runs ${allowRoute(codeOf(before, now, found))}`) +
    "A branch switch, merge or pull that brings other guard files stops here once too."
  );
}

function onShell(event) {
  const before = accepted();
  const now = current(before);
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

/** Whether `path` is `dir` or inside it. */
function inside(path, dir) {
  const rest = relative(samePath(dir), samePath(path));
  return !rest.startsWith("..") && !isAbsolute(rest);
}

/**
 * The file `absolute` names, from the checkout's root with `/`, by where its folder really is: an
 * edit through a link to a folder is the edit of the file it reaches. Undefined outside the root.
 */
function fromRoot(absolute) {
  const where = join(real(dirname(absolute)), basename(absolute));
  return inside(where, ROOT) && where.length > ROOT.length
    ? where
        .slice(ROOT.length + 1)
        .split(sep)
        .join("/")
    : undefined;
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
    const value = entry(path);
    if (marked === path && !NOT_READ.includes(value)) {
      keep(path, value);
    }
  }
}

function refuse(reason) {
  process.stderr.write(`Refused: ${reason}\n`);
  process.exit(1);
}

function allowCommand(code) {
  const before = accepted();
  const now = current(before);
  const found = changes(before, now);
  if (found.length === 0) {
    process.stdout.write("The guard files are as accepted: nothing to allow.\n");
    return;
  }
  if (unread(found)) {
    const lines = found.filter(({ how }) => NOT_READ.includes(how));
    refuse(
      `${lines.map(({ path, how }) => `${how}: ${path}\n`).join("")}${NOT_READ_WAY_OUT}. Then ` +
        "run this again.",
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

try {
  hookLog = await import("./lib/hook-log.mjs");
} catch {
  // a missing or broken Hook log changes no verdict
}
try {
  payload = allowing ? {} : JSON.parse(readFileSync(0, "utf8"));
  GIT = realpathSync(gitDir());
  RECORDS = join(GIT, "kc-guard-files");
  EDITS = join(GIT, "kc-guard-files-edits");
  if (allowing) {
    allowCommand(process.argv[3]);
  } else {
    if (SHELL_TOOLS.includes(payload.tool_name)) {
      onShell(payload.hook_event_name);
    } else if (EDIT_TOOLS.includes(payload.tool_name)) {
      onEdit(payload.hook_event_name, payload);
    }
    note("allow", "");
  }
} catch (error) {
  if (allowing || EDIT_TOOLS.includes(payload.tool_name)) {
    // The editing tools are never blocked by a failure: they are how a guard file is put back.
    const reason = `The guard files check failed: ${error.message}`;
    note("no-verdict", reason);
    process.stderr.write(`${reason}\n`);
    process.exit(1);
  }
  deny(
    `BLOCKED: the guard files check cannot compare the guard files: ${error.message}\n` +
      "Shell commands are denied until it can. Stop and ask Nicklas. In his own terminal he puts " +
      "right or removes what this names. With the folder of the check's records removed, the " +
      "next call accepts the guard files as they are then.",
    "no-verdict",
  );
}

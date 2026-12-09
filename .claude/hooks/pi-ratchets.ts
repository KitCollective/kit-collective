// Pi extension: runs the Claude Code guards on Pi tool calls (docs/agents/error-ratcheting.md).
// A machine loads it from the `extensions` list in Pi's user settings, which Pi reads in
// every run, also headless ones. It lives here and not in `.pi/` (docs/agents/pi-harness-archived.md).
//
// - Shell tools: ratchets.mjs, holdout-guard.mjs and, where the checkout has it,
//   guard-files.mjs. Read, grep, edit and write: holdout-guard.mjs.
// - Edit and write of a guard file are denied: Pi asks nobody before an edit.
//
// Active in a guarded folder: this checkout, a registered worktree of it, or another folder that
// has .claude/hooks/ratchets.mjs. The first two run their own guards, and this checkout's where an
// older branch lacks one. The third is judged by this checkout's guards, so its own code is never
// run. A write to a guard file in a guarded folder is denied from any session. Every other folder
// is left alone.
// A guard that fails, cannot start or does not answer blocks the call, and so does a failure here.
//
// Not caught: `pi --no-extensions`, MCP tools, Pi's other tools (`find`, `ls`), a shell command or
// read from a session outside the folders above, and what the guards themselves do not see.
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, parse, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** The fields the guards read from the input of Pi's built-in tools. */
type ToolInput = { command?: unknown; path?: unknown; glob?: unknown; pattern?: unknown };

const HOME_CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOOKS = join(".claude", "hooks");
const LIMIT_MS = 90_000;
const SHELLS: Record<string, string> = { bash: "Bash", powershell: "PowerShell" };
const GUARD_FILE =
  /(^|\/)(\.claude\/hooks(\/|$)|\.claude\/settings(\.[\w-]+)*\.json$|\.cursor\/hooks(\/|$)|\.cursor\/hooks\.json$|kc-guard-files(-edits)?\/)/i;

const comparable = (path: string) =>
  process.platform === "win32" ? resolve(path).toLowerCase() : resolve(path);

/** What `read` returns, or `missing` when nothing is there. Any other failure blocks the call. */
function ifThere<T>(read: () => T, missing: T): T {
  try {
    return read();
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT" || code === "ENOTDIR") return missing;
    throw error;
  }
}

/** This checkout and the worktrees its own git data lists, as comparable paths. */
function ownFolders(): Set<string> {
  const folders = new Set([comparable(HOME_CHECKOUT)]);
  // Not there without worktrees, or when this checkout is one and its `.git` is a file.
  const worktrees = join(HOME_CHECKOUT, ".git", "worktrees");
  for (const name of ifThere(() => readdirSync(worktrees), [])) {
    const pointer = ifThere(() => readFileSync(join(worktrees, name, "gitdir"), "utf8"), "");
    if (pointer) folders.add(comparable(dirname(resolve(worktrees, name, pointer.trim()))));
  }
  return folders;
}

/**
 * The closest folder at or above `path` that is one of `own` or has the ratchet runner. An own
 * folder counts without the runner, so removing the runner does not switch the guards off.
 */
function guardedFolder(path: string, own: Set<string>): string | null {
  for (let dir = resolve(path); ; dir = dirname(dir)) {
    if (own.has(comparable(dir)) || existsSync(join(dir, HOOKS, "ratchets.mjs"))) return dir;
    if (dirname(dir) === dir) return null;
  }
}

/** The file an NTFS path reaches: `name::$DATA` is `name`. The drive keeps its colon. */
function streamless(path: string): string {
  if (process.platform !== "win32") return path;
  const { root } = parse(path);
  return root + path.slice(root.length).replace(/:[^\\/]*/g, "");
}

/** The file `path` names to Pi's file tools (`utils/paths.js` in Pi). */
function spelled(cwd: string, path: string): string {
  // Every Unicode space but the plain one reads as a plain one.
  let name = path.replace(/(?! )\p{Zs}/gu, " ").replace(/^@/, "");
  if (process.platform === "win32" && !name.includes("\\")) {
    name = name.replace(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/|$)/i, "$1:/");
  }
  name = name.replace(/^~(?=$|[\\/])/, homedir());
  return streamless(resolve(cwd, name.startsWith("file://") ? fileURLToPath(name) : name));
}

/** Where `path` links to, or null when it is not a link. */
function linkTarget(path: string): string | null {
  try {
    return readlinkSync(path);
  } catch {
    return null;
  }
}

/** `absolute` with its links resolved, also a link to something that is not there yet. */
function linked(absolute: string, hops = 0): string {
  let rest = "";
  // A link's target can name a stream too, so each round starts without one.
  for (let dir = streamless(absolute); ; dir = dirname(dir)) {
    try {
      return streamless(join(realpathSync(dir), rest));
    } catch {
      // Writing through such a link creates its target. The count ends a loop of links.
      const to = linkTarget(dir);
      if (to !== null) {
        if (hops >= 40) throw new Error(`too many links at ${dir}`);
        const from = linked(dirname(dir), hops + 1);
        return linked(join(resolve(from, to), rest), hops + 1);
      }
      if (dirname(dir) === dir) return absolute;
      rest = join(basename(dir), rest);
    }
  }
}

/**
 * `null` when the guard allows the call, else why it is blocked. These guards deny with a non-zero
 * exit and say why on stderr; stdout is not read.
 */
function judge(script: string, payload: string): Promise<string | null> {
  return new Promise((done) => {
    let stderr = "";
    const child = spawn("node", [script], { stdio: ["pipe", "ignore", "pipe"] });
    const timer = setTimeout(() => {
      child.kill();
      done(`Guard did not answer in time: ${script}`);
    }, LIMIT_MS);
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      done(`Guard could not start: ${error.message}`);
    });
    child.on("close", (status) => {
      clearTimeout(timer);
      done(status === 0 ? null : stderr.trim() || `Guard failed: ${script}`);
    });
    child.stdin.on("error", () => {
      // a guard that does not read its input is judged by its exit code
    });
    child.stdin.end(payload);
  });
}

/** The checkout's git directory: `.git` itself, or where a worktree's `.git` file points. */
function gitDir(checkout: string): string {
  const dotGit = join(checkout, ".git");
  try {
    const pointer = readFileSync(dotGit, "utf8");
    return resolve(checkout, pointer.replace(/^gitdir:/, "").trim());
  } catch {
    return dotGit;
  }
}

/** Per checkout, whether its first shell call found the guard files check. */
const checked = new Map<string, boolean>();

/**
 * Whether to run the guard files check. This checkout always has it. A worktree has it when its
 * script or records are there, since an older branch has neither. The first answer stands for the
 * session, so a command can neither remove the check nor bring in a script to be run as one.
 * settings.json is not asked: a command can change it.
 */
function checksGuardFiles(checkout: string): boolean {
  const here = comparable(checkout);
  const known = checked.get(here);
  if (known !== undefined) return known;
  const found =
    here === comparable(HOME_CHECKOUT) ||
    existsSync(join(checkout, HOOKS, "guard-files.mjs")) ||
    existsSync(join(gitDir(checkout), "kc-guard-files"));
  checked.set(here, found);
  return found;
}

/** The call as Claude Code describes it and the guards that judge it. */
function route(toolName: string, input: ToolInput, checkout: string, cwd: string) {
  const shell = SHELLS[toolName];
  if (shell) {
    const guards = ["ratchets.mjs", "holdout-guard.mjs"];
    if (checksGuardFiles(checkout)) guards.push("guard-files.mjs");
    return { tool_name: shell, tool_input: { command: input.command }, guards };
  }
  const guards = ["holdout-guard.mjs"];
  const path = input.path ? spelled(cwd, String(input.path)) : undefined;
  // Edit and write count as reads too: an edit shows what the file holds.
  if (toolName === "read" || toolName === "edit" || toolName === "write") {
    return { tool_name: "Read", tool_input: { file_path: path }, guards };
  }
  if (toolName === "grep") {
    const tool_input = { pattern: input.pattern, path, glob: input.glob };
    return { tool_name: "Grep", tool_input, guards };
  }
  return null;
}

/** The guards seen missing in a checkout, so one that turns up mid-session is not run. */
const lacked = new Set<string>();

/**
 * The checkout's copy of a guard, or this checkout's when an older branch lacks it. Not for
 * guard-files.mjs, which compares the files of the checkout it is in.
 */
function guardScript(checkout: string, guard: string): string {
  const script = join(checkout, HOOKS, guard);
  if (guard === "guard-files.mjs") return script;
  if (!existsSync(script)) lacked.add(script);
  return lacked.has(script) ? join(HOME_CHECKOUT, HOOKS, guard) : script;
}

/** Per guarded folder, the checkout whose guards judge it. */
const judges = new Map<string, string>();

/**
 * The folder itself when it is one of `own`, else this checkout. The first answer stands for the
 * session, so registering a folder as a worktree later does not make its code the judge.
 */
function judgingCheckout(folder: string, own: Set<string>): string {
  const here = comparable(folder);
  const checkout = judges.get(here) ?? (own.has(here) ? folder : HOME_CHECKOUT);
  judges.set(here, checkout);
  return checkout;
}

/** Why Pi must not run the call, or nothing when it may. */
async function check(toolName: string, input: ToolInput, cwd: string) {
  const own = ownFolders();
  // By the resolved path too: a session can reach a worktree through a link.
  const folder = guardedFolder(cwd, own) ?? guardedFolder(linked(cwd), own);

  if (toolName === "edit" || toolName === "write") {
    // Both names: a link can lead into a guard folder, and a guard file can be a link out of it.
    const named = spelled(cwd, String(input.path ?? ""));
    const path = [named, linked(named)]
      .map((candidate) => candidate.replace(/\\/g, "/"))
      .find((it) => GUARD_FILE.test(it) && (folder !== null || guardedFolder(it, own) !== null));
    if (path) {
      return {
        block: true,
        reason: `BLOCKED: ${path} is a guard file. Pi does not edit guard files; ask Nicklas.`,
      };
    }
  }

  if (!folder) return;
  const checkout = judgingCheckout(folder, own);
  const call = route(toolName, input, checkout, cwd);
  if (!call) return;

  const payload = JSON.stringify({
    hook_event_name: "PreToolUse",
    tool_name: call.tool_name,
    tool_input: call.tool_input,
    cwd,
  });
  for (const guard of call.guards) {
    const reason = await judge(guardScript(checkout, guard), payload);
    if (reason !== null) return { block: true, reason };
  }
}

export default function piRatchets(pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    try {
      return await check(event.toolName, event.input, ctx.cwd);
    } catch (error) {
      return { block: true, reason: `BLOCKED: the guard could not judge this call: ${error}` };
    }
  });
}

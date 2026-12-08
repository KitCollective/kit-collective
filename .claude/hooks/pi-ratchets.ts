// Pi extension: runs the Claude Code guards on Pi tool calls (docs/agents/error-ratcheting.md).
// A machine loads it from the `extensions` list in Pi's user settings, which Pi reads in
// every run, also headless ones. It lives here and not in `.pi/` (docs/agents/pi-harness-archived.md).
//
// - Shell tools: ratchets.mjs, holdout-guard.mjs and, where the checkout has it,
//   guard-files.mjs. Read and grep: holdout-guard.mjs.
// - Edit and write of a guard file are denied: Pi asks nobody before an edit.
//
// Active when the session folder is inside this checkout, a registered worktree of it or another
// folder that has .claude/hooks/ratchets.mjs. The first two run their own guards. Any other folder
// is judged by this checkout's guards, so its own code is never run. A write to a guard file in
// such a folder is denied from anywhere.
// A guard that fails, cannot start or does not answer blocks the call.
//
// Not caught: `pi --no-extensions`, MCP tools, a shell command or read from a session outside the
// folders above, and what the guards themselves do not see.
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** The fields the guards read from the input of Pi's built-in tools. */
type ToolInput = { command?: unknown; path?: unknown; glob?: unknown };

const HOME_CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const HOOKS = join(".claude", "hooks");
const LIMIT_MS = 90_000;
const SHELLS: Record<string, string> = { bash: "Bash", powershell: "PowerShell" };
const GUARD_FILE =
  /(^|\/)(\.claude\/hooks(\/|$)|\.claude\/settings(\.[\w-]+)*\.json$|\.cursor\/hooks(\/|$)|\.cursor\/hooks\.json$|kc-guard-files(-edits)?\/)/i;

const comparable = (path: string) =>
  process.platform === "win32" ? resolve(path).toLowerCase() : resolve(path);

/** This checkout and the worktrees its own git data lists, as comparable paths. */
function ownFolders(): Set<string> {
  const folders = new Set([comparable(HOME_CHECKOUT)]);
  const worktrees = join(HOME_CHECKOUT, ".git", "worktrees");
  try {
    for (const name of readdirSync(worktrees)) {
      const pointer = readFileSync(join(worktrees, name, "gitdir"), "utf8").trim();
      folders.add(comparable(dirname(resolve(worktrees, name, pointer))));
    }
  } catch {
    // no worktrees, or this checkout is one itself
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

/** `path` as Pi's file tools resolve it (`utils/paths.js` in Pi). */
function spelled(cwd: string, path: string): string {
  let name = path.replace(/[  -   　]/g, " ").replace(/^@/, "");
  if (process.platform === "win32" && !name.includes("\\")) {
    name = name.replace(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/|$)/i, "$1:/");
  }
  name = name.replace(/^~(?=$|[\\/])/, homedir());
  return resolve(cwd, name.startsWith("file://") ? fileURLToPath(name) : name);
}

/** `absolute` with the links of the part that exists resolved. */
function linked(absolute: string): string {
  let rest = "";
  for (let dir = absolute; ; dir = dirname(dir)) {
    try {
      return join(realpathSync(dir), rest);
    } catch {
      if (dirname(dir) === dir) return absolute;
      rest = join(basename(dir), rest);
    }
  }
}

/** `null` when the guard allows the call, else why it is blocked. */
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

/**
 * Whether the checkout has the guard files check. Its records count too, so a command that removes
 * the script does not switch the check off. settings.json is not asked: a command can change it.
 */
const checksGuardFiles = (checkout: string) =>
  existsSync(join(checkout, HOOKS, "guard-files.mjs")) ||
  existsSync(join(gitDir(checkout), "kc-guard-files"));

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
  if (toolName === "read") {
    return { tool_name: "Read", tool_input: { file_path: path }, guards };
  }
  if (toolName === "grep") {
    return { tool_name: "Grep", tool_input: { path, glob: input.glob }, guards };
  }
  return null;
}

export default function piRatchets(pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    const own = ownFolders();
    const folder = guardedFolder(ctx.cwd, own);
    const input: ToolInput = event.input;

    if (event.toolName === "edit" || event.toolName === "write") {
      // Both names: a link can lead into a guard folder, and a guard file can be a link out of it.
      const named = spelled(ctx.cwd, String(input.path ?? ""));
      const path = [named, linked(named)]
        .map((candidate) => candidate.replace(/\\/g, "/"))
        .find((it) => GUARD_FILE.test(it) && (folder !== null || guardedFolder(it, own) !== null));
      if (!path) return;
      return {
        block: true,
        reason: `BLOCKED: ${path} is a guard file. Pi does not edit guard files; ask Nicklas.`,
      };
    }

    if (!folder) return;
    const checkout = own.has(comparable(folder)) ? folder : HOME_CHECKOUT;
    const call = route(event.toolName, input, checkout, ctx.cwd);
    if (!call) return;

    const payload = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: call.tool_name,
      tool_input: call.tool_input,
      cwd: ctx.cwd,
    });
    for (const guard of call.guards) {
      const reason = await judge(join(checkout, HOOKS, guard), payload);
      if (reason !== null) return { block: true, reason };
    }
  });
}

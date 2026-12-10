#!/usr/bin/env node
// PreToolUse guard for the Holdout (ADR-0060, KIT-348). Denies Read, Grep and shell calls (Bash,
// PowerShell, Monitor) that reach the Holdout repo directly: a path inside a local clone, written
// with either separator, or a gh/git command that names it. The way
// in is `node scripts/scenarios.mjs titles|read`; `read` writes a run-log line. This is provenance,
// not unforgeability: it stops the ordinary route, and the log shows the rest. A command that builds
// the name at runtime (`node -e`, a script, a child process) gets past it. Docs: docs/agents/scenarios.md.
// Deny = exit 2 with the message on stderr. Allow = exit 0, no output. A payload or config the hook
// cannot read is a deny (fail closed), as in ratchets.mjs.
// Every answer is also written to the Hook log (lib/hook-log.mjs): allow, deny, or no-verdict for
// an error caught at the bottom. The log is loaded apart from the other modules and changes no
// answer.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

let hookLog = null;
try {
  hookLog = await import("./lib/hook-log.mjs");
} catch {
  // a missing or broken Hook log changes no verdict
}
let payload = {};

function note(verdict, reason) {
  try {
    hookLog?.record({
      ...hookLog.describe(payload),
      event: "PreToolUse",
      hook: "holdout-guard.mjs",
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
  process.stderr.write(
    `${reason}\nThe Holdout is read only through the Scenario CLI: ` +
      "node scripts/scenarios.mjs titles|read --project <name> --milestone <name>\n",
  );
  process.exit(2);
}

/** The Holdout's directory name, from `scenarios.holdoutRepo` (`Owner/name`). */
function holdoutName() {
  const config = JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8"));
  const name = basename(String(config.scenarios.holdoutRepo)).toLowerCase();
  if (!name) {
    throw new Error("scenarios.holdoutRepo is empty");
  }
  return name;
}

/** True when a path has a segment that is the Holdout, or its `.git` form. */
const isName = (segment, name) => {
  // Windows drops dots and spaces at the end of a name.
  const lower = segment.toLowerCase().replace(/[. ]+$/, "");
  return lower === name || lower === `${name}.git`;
};
const inHoldout = (path, name) => path.split(/[\\/]/).some((segment) => isName(segment, name));

/** True when the bare word names a directory under the hook's cwd (any letter case). */
function directoryExists(cwd, word) {
  const dir = resolve(cwd || root);
  try {
    const entry = readdirSync(dir).find((e) => e.toLowerCase() === word.toLowerCase());
    return entry !== undefined && statSync(join(dir, entry)).isDirectory();
  } catch {
    return false;
  }
}

const resolveFrom = (cwd, path) => resolve(cwd || root, path);

// One `node scripts/scenarios.mjs ...` invocation and nothing chained to it.
const CLI = /^\s*node\s+(\S*scripts\/scenarios\.mjs)(?:\s|$)/;
const CHAINING = /[;&|`\n]|\$\(|[<>]\(/;
// PowerShell evaluates more than that inside an argument, so there the CLI line must be plain.
const STRICT_CHAINING = /[;&|`\n\r(){}$@,<>]/;

// Every word, whatever shell syntax joins it: split on whitespace, quotes, redirections,
// subshell and substitution brackets, `=` (flag=value) and the command separators.
const BASH_WORDS = /[\s"'`;&|()<>=]+/;
// PowerShell also joins words with braces, commas and `-Name:value`.
const OTHER_WORDS = /[\s"'`;&|()<>={},:]+/;

function isScenarioCli(command, name, chaining) {
  const match = CLI.exec(command);
  return Boolean(match) && !chaining.test(command) && !inHoldout(match[1], name);
}

/** One reading of a shell command: the reason to deny it, or null. */
function scan(command, cwd, name, separators) {
  if (/(^|[\s;&|(`])(gh|git)\s/.test(command) && command.toLowerCase().includes(name)) {
    return `gh/git commands that target the Holdout (${name}) are denied.`;
  }
  const words = command.split(separators).filter(Boolean);
  for (const [index, word] of words.entries()) {
    if (/[\\/]/.test(word) && inHoldout(word, name)) {
      return `A path inside the Holdout (${name}) is denied: ${word}`;
    }
    if (isName(word, name)) {
      if (words[index - 1] === "cd" || directoryExists(cwd, word)) {
        return `A directory named like the Holdout (${name}) is denied: ${word}`;
      }
    }
  }
  return null;
}

function decideShell(tool, command, cwd, name, normalize) {
  if (cwd && inHoldout(resolve(cwd), name)) {
    return `A shell command from inside the Holdout (${name}) is denied.`;
  }
  if (tool === "Bash") {
    return isScenarioCli(command, name, CHAINING) ? null : scan(command, cwd, name, BASH_WORDS);
  }
  // The script path may be written with backslashes there.
  if (isScenarioCli(command.replace(/\\/g, "/"), name, STRICT_CHAINING)) {
    return null;
  }
  // As written, and rewritten to Bash spellings: either reading can deny.
  return scan(command, cwd, name, OTHER_WORDS) ?? scan(normalize(command), cwd, name, OTHER_WORDS);
}

function decide(payload, name, { SHELL_TOOLS, normalizeShellCommand }) {
  const input = payload.tool_input ?? {};
  const cwd = typeof payload.cwd === "string" ? payload.cwd : "";
  switch (payload.tool_name) {
    case "Read":
      return inHoldout(resolveFrom(cwd, String(input.file_path ?? "")), name)
        ? `Reading a file inside the Holdout (${name}) is denied.`
        : null;
    case "Grep":
      return inHoldout(resolveFrom(cwd, String(input.path ?? ".")), name) ||
        inHoldout(String(input.glob ?? ""), name)
        ? `Searching inside the Holdout (${name}) is denied.`
        : null;
    default:
      return SHELL_TOOLS.includes(payload.tool_name)
        ? decideShell(
            payload.tool_name,
            String(input.command ?? ""),
            cwd,
            name,
            normalizeShellCommand,
          )
        : null;
  }
}

try {
  payload = JSON.parse(readFileSync(0, "utf8"));
  if (typeof payload !== "object" || payload === null) {
    throw new Error("payload is not an object");
  }
  // Loaded here so that a broken module is a deny, not a crash the tool call survives.
  const reason = decide(payload, holdoutName(), await import("./shell-command.mjs"));
  if (reason) {
    deny(reason);
  }
  note("allow", "");
} catch (error) {
  deny(`Holdout guard could not read its input: ${error.message}`, "no-verdict");
}

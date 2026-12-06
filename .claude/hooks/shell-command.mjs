// Rewrites PowerShell and Windows spellings of a shell command into the Bash spellings the
// guards match. A guard reads the original command too, so a rewrite can only add a denial.

import { win32 } from "node:path";

/** The tools that run shell text; each carries it in `tool_input.command`. */
export const SHELL_TOOLS = ["Bash", "PowerShell", "Monitor"];

const NOT_GIT_BASH = /[\\/](system32|windowsapps)[\\/]/i;

/**
 * The bash that runs the ratchets, or null. On Windows it must be Git's: PATH can offer the Linux
 * subsystem's, which reads neither the checkout's line endings nor its environment.
 * @param {{ platform: string, env: Record<string, string | undefined>,
 *   exists: (path: string) => boolean, gitExecPath: () => string }} system
 */
export function resolveBash({ platform, env, exists, gitExecPath }) {
  if (platform !== "win32") {
    return "bash";
  }
  const candidates = [
    () => env.CLAUDE_CODE_GIT_BASH_PATH,
    () => {
      const exec = gitExecPath();
      return exec && win32.join(exec, "..", "..", "..", "bin", "bash.exe");
    },
    () => env.EXEPATH && win32.join(env.EXEPATH, "bash.exe"),
  ];
  for (const candidate of candidates) {
    const path = candidate();
    if (path && !NOT_GIT_BASH.test(path) && exists(path)) {
      return path;
    }
  }
  return null;
}

const ALIASES = new Map(
  Object.entries({
    cd: ["set-location", "sl", "chdir", "push-location", "pushd"],
    rm: ["remove-item", "ri", "del", "erase", "rd", "rmdir"],
    mv: ["move-item", "mi", "move", "rename-item", "ren", "rni"],
    cp: ["copy-item", "cpi", "copy"],
    truncate: ["clear-content", "clc", "clear-item", "cli"],
    tee: ["set-content", "sc", "add-content", "ac", "out-file", "tee-object"],
    sleep: ["start-sleep"],
  }).flatMap(([verb, names]) => names.map((name) => [name, verb])),
);

// The other commands a guard looks for. Any word that is neither one of these nor an alias is left
// as written: a script path can be what a guard allows, and an unchanged command is read only once.
const GUARDED = new Set(
  "cd cp curl dd docker find for gh git mv node npm pnpm rm sed shred sleep tee truncate turbo unlink vitest while yarn".split(
    " ",
  ),
);

// A command starts the text or follows a separator; `${` opens a variable, not a block.
const COMMAND_WORD = /(?<=^|[;|&(\n]|(?<!\$)\{)([ \t\r]*)("[^"\n]*"|'[^'\n]*'|[^\s;|&(){}'"<>]+)/g;
const SUFFIX = /\.(exe|cmd|bat|com|ps1)$/i;

// `cmd /c <command>` and `pwsh -Command <command>`: what follows is a command of its own.
const OTHER_SHELL =
  /(?<![\w.-])(?:["']?(?:[^\s"';|&]*\/)?)(cmd(?:\.exe)?["']?(?:[ \t]+\/[a-z](?::\w+)?)*?[ \t]+\/[ck]|(?:pwsh|powershell)(?:\.exe)?["']?(?:[ \t]+-[a-z]+(?:[ \t]+(?![-"'])\w+)?)*?[ \t]+-c(?:ommand)?)[ \t]+(?:(["'])([^\n]*?)\2|(?=\S))/gi;

function otherShell(_match, invocation, _quote, command) {
  const shell = /^cmd/i.test(invocation) ? "cmd /c" : "pwsh -c";
  return `${shell}; ${command ?? ""}`;
}

// `$out = <command>`: the right-hand side is a command. `$env:X =` is handled on its own.
const ASSIGNMENT =
  /(?<=^|[;|&({\n])([ \t\r]*)(?:\[[\w.[\]]+\][ \t]*)?\$(?!\{?env:)(?:\{[^}\n]*\}|[\w:]+)(?:\.\w+|\[[^\]\n]*\])*[ \t]*[-+*/]?=(?!=)[ \t]*/gi;

const EACH = /(?<=^|[;|&(\n]|(?<!\$)\{)([ \t\r]*)(foreach-object|foreach|%)(?![\w-])/gi;
const CALLS_GH = /(^|[^\w-])gh(\.exe|\.cmd)?["']?[ \t]/i;

/** The text of the `{ ... }` blocks that follow position `from`, past any switches between them. */
function blocksAfter(text, from) {
  let found = "";
  let at = from;
  for (;;) {
    const open = /^(?:\s|-\w+)*\{/.exec(text.slice(at));
    if (!open) {
      return found;
    }
    let depth = 1;
    let end = at + open[0].length;
    for (; end < text.length && depth > 0; end += 1) {
      depth += text[end] === "{" ? 1 : text[end] === "}" ? -1 : 0;
    }
    found += text.slice(at + open[0].length, end);
    at = end;
  }
}

/**
 * The `foreach (...)` statement is a loop. `ForEach-Object` and `%` pass on what is piped to them,
 * so they are read as a loop only when their block calls gh.
 */
function loop(match, space, word, offset, text) {
  const after = offset + match.length;
  const statement = /^foreach$/i.test(word) && /^\s*\(/.test(text.slice(after));
  return statement || CALLS_GH.test(blocksAfter(text, after)) ? `${space}for` : match;
}

function commandWord(match, space, word) {
  if (word.includes("$") || word.includes("=")) {
    return match;
  }
  const bare = word.replace(/^["']|["']$/g, "");
  const name = bare.split("/").pop().replace(SUFFIX, "").toLowerCase();
  const verb = ALIASES.get(name) ?? (GUARDED.has(name) ? name : null);
  return verb ? `${space}${verb}` : match;
}

/** `cd -Path x` and `cd -LiteralPath:x` become `cd x`: the guards read the directory after `cd`. */
function plainCd(segment) {
  return segment
    .replace(/[ \t]\/d(?=[ \t])/i, "")
    .replace(/-(?:literalpath|path|lp)(?::|[ \t]+)/gi, "")
    .replace(/[ \t]+-passthru\b/gi, "")
    .replace(/[ \t]+-(?:erroraction|ea)(?::|[ \t]+)\w+/gi, "");
}

// `-r`, `-Recurse`, `-Recurse:$true`, and `/s` under cmd.
const RECURSE = /^-r(e(c(u(r(se?)?)?)?)?)?(:\$true)?$|^-rf$|^\/s$/i;
// Parameters whose value is the next word; every other switch stands alone.
const WITH_VALUE =
  /^-(erroraction|ea|warningaction|wa|informationaction|infa|errorvariable|ev|warningvariable|wv|informationvariable|iv|outvariable|ov|outbuffer|ob|include|exclude|filter|stream|credential)$/i;
const SWITCH = /^-|^\/[qfa]$/i;

/** `rm <args>` with a recurse switch becomes `rm -rf <paths>`; a comma separates two paths. */
function recursiveRemove(match, args) {
  const words = args
    .replace(/-(path|literalpath):/gi, "")
    .split(/[ \t]*,[ \t]*|[ \t]+/)
    .filter(Boolean);
  if (!words.some((word) => RECURSE.test(word))) {
    return match;
  }
  const paths = [];
  for (let i = 0; i < words.length; i += 1) {
    if (WITH_VALUE.test(words[i])) {
      i += 1;
    } else if (!RECURSE.test(words[i]) && !SWITCH.test(words[i])) {
      paths.push(words[i]);
    }
  }
  const tail = /[ \t]+$/.exec(args)?.[0] ?? "";
  return `rm -rf ${paths.join(" ")}${tail}`;
}

function seconds(_match, unit, count) {
  const value = unit && /^-m/i.test(unit) ? Math.ceil(Number(count) / 1000) : count;
  return `sleep ${value}`;
}

/** @param {string} text */
export function normalizeShellCommand(text) {
  return (
    String(text)
      .replace(/`\r?\n/g, " ")
      .replace(/(?<=[\w-])`(?=[\w-])/g, "")
      .replace(/\\/g, "/")
      .replace(OTHER_SHELL, otherShell)
      .replace(ASSIGNMENT, "$1")
      .replace(EACH, loop)
      .replace(COMMAND_WORD, commandWord)
      // New-Item only overwrites when forced.
      .replace(/(?<=^|[;|&({\n][ \t]*)(new-item|ni)(?=[ \t][^;|&\n]*-fo)/gi, "tee")
      .replace(/\b(for|while)\(/g, "$1 (")
      .replace(
        /\$\{?env:([A-Za-z_]\w*)\}?[ \t]*=(?!=)[ \t]*/gi,
        (_, name) => `${name.toUpperCase()}=`,
      )
      .replace(/\$\{env:([A-Za-z_]\w*)\}|\$env:([A-Za-z_]\w*)/gi, (_, a, b) => `$${a ?? b}`)
      // A quote around `;`, `&` or `|` stays: without it they would end the command.
      .replace(/(["'])([^"'\s;&|]*)\1/g, "$2")
      .replace(/(?<=[\s=(,:])\.\/(?=\S)/g, "")
      .replace(/(?<=^|[;|&({\n][ \t]*)cd[ \t][^;|&\n)}]*/g, plainCd)
      .replace(/(?<=^|[;|&({\n][ \t]*)rm[ \t]+([^;|&\n)}]*)/g, recursiveRemove)
      .replace(
        /(?<=^|[;|&({\n][ \t]*)sleep[ \t]+(-[a-z]+(?:[ \t]*:[ \t]*|[ \t]+))?(\d+)/gi,
        seconds,
      )
  );
}

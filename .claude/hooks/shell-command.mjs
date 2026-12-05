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
    truncate: ["clear-content", "clc"],
    tee: ["set-content", "sc", "add-content", "ac", "out-file", "tee-object"],
    sleep: ["start-sleep"],
    for: ["foreach", "foreach-object"],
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
const SUFFIX = /\.(exe|cmd|bat|com)$/i;

function commandWord(match, space, word) {
  if (word.includes("$") || word.includes("=")) {
    return match;
  }
  const bare = word.replace(/^["']|["']$/g, "");
  const name = bare.split("/").pop().replace(SUFFIX, "").toLowerCase();
  const verb = ALIASES.get(name) ?? (GUARDED.has(name) ? name : null);
  return verb ? `${space}${verb}` : match;
}

const RECURSE = /^-r(e(c(u(r(se?)?)?)?)?)?$|^-rf$/i;
const DROPPED = /^-(f(o(r(ce?)?)?)?|confirm(:.*)?|path|literalpath)$/i;
const WITH_VALUE = /^-(erroraction|ea)$/i;

/** `rm <args>` with a PowerShell recurse switch becomes `rm -rf <paths>`. */
function recursiveRemove(match, args) {
  const words = args
    .replace(/-(path|literalpath):/gi, "")
    .split(/[ \t]+/)
    .filter(Boolean);
  if (!words.some((word) => RECURSE.test(word))) {
    return match;
  }
  const paths = [];
  for (let i = 0; i < words.length; i += 1) {
    if (WITH_VALUE.test(words[i])) {
      i += 1;
    } else if (!RECURSE.test(words[i]) && !DROPPED.test(words[i])) {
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
      .replace(COMMAND_WORD, commandWord)
      // New-Item only overwrites when forced.
      .replace(/(?<=^|[;|&({\n][ \t]*)(new-item|ni)(?=[ \t][^;|&\n]*-fo)/gi, "tee")
      .replace(/\b(for|while)\(/g, "$1 (")
      .replace(
        /\$\{?env:([A-Za-z_]\w*)\}?[ \t]*=(?!=)[ \t]*/gi,
        (_, name) => `${name.toUpperCase()}=`,
      )
      .replace(/\$\{env:([A-Za-z_]\w*)\}|\$env:([A-Za-z_]\w*)/gi, (_, a, b) => `$${a ?? b}`)
      .replace(/(["'])([^"'\s]*)\1/g, "$2")
      .replace(/(?<=[\s=(,:])\.\/(?=\S)/g, "")
      .replace(/(?<=^|[;|&({\n][ \t]*)rm[ \t]+([^;|&\n)}]*)/g, recursiveRemove)
      .replace(/(?<=^|[;|&({\n][ \t]*)sleep[ \t]+(-[a-z]+[ \t]+)?(\d+)/gi, seconds)
  );
}

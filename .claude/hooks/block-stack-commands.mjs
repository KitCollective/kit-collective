// Factory ratchet (harness-v2/46): a GitHub stack is created, rewritten and merged only through
// `node scripts/stack.mjs`, which pins gh stack, holds the layer limit and pushes with a lease.
// This hook denies the same commands when they are run directly, each with its own reason:
//   gh stack ..., the extension's binary (gh-stack) and its gs wrapper; gh extension with any
//   subcommand but list, search or browse; gh alias set or import; gh pr edit --base; a force
//   push or a delete of a layer branch (stack/<effort>-<NN>, or a branch in the gh-stack state
//   file of the git directory); git commit --amend on a layer branch.
// It reads commands, not text, with the reader of block-dangerous-git.mjs: quotes and backslashes
// removed, commands split at ; & | newlines and parentheses, `$(...)`, backticks, here-documents
// and quoted words read again, and a word run by a shell, ssh or eval searched as text. A script
// file that a shell, `source`, `.` or a path runs is read, up to 512 KiB, and judged the same way.
// What it does not see is listed in docs/agents/error-ratcheting.md. judge() gives the reason it
// denies, or null.
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { base, commands, evaluates } from "./block-dangerous-git.mjs";
import { shellValue } from "./lib/hook-text.mjs";

/** A layer branch: `stack/<effort>-<NN>`. scripts/stack.mjs names it the same way; a test compares. */
export const LAYER_BRANCH = /^stack\/[\w.-]+-\d+$/;

const SCRIPT_MAX = 512 * 1024;
const STATE_MAX = 1024 * 1024;
const GIT_TIMEOUT = 10_000;

const SEE = "docs/agents/stacked-pull-requests.md";
export const REASONS = Object.freeze({
  stack: `BLOCKED: gh stack runs only through node scripts/stack.mjs (add, submit, rebase, push, merge, status): it pins the version, the layer limit and the lease. See ${SEE}.`,
  extension: `BLOCKED: gh extension install, upgrade, remove, exec and create are not run by an agent. A person installs the pinned gh stack in a terminal of their own. See ${SEE}.`,
  alias: `BLOCKED: gh alias set and import could name an alias for gh stack. A person sets aliases in a terminal of their own. See ${SEE}.`,
  base: `BLOCKED: gh pr edit --base moves a pull request off its base. A layer's base is set by node scripts/stack.mjs, and every other pull request targets development. See ${SEE}.`,
  force: `BLOCKED: a force push or a delete of a stack layer branch (stack/<effort>-<NN>) outside node scripts/stack.mjs, which pushes with a lease. See ${SEE}.`,
  amend: `BLOCKED: git commit --amend on a stack layer branch rewrites a layer outside node scripts/stack.mjs. Add a commit and run node scripts/stack.mjs rebase. See ${SEE}.`,
  unreadable: `BLOCKED: this command touches git or gh in a way that cannot be read (the branch, the directory or the subcommand is built while it runs), so it cannot be shown not to rewrite a stack layer. Write the command out. See ${SEE}.`,
  script: `BLOCKED: a script this command runs is too large to read for stack commands. See ${SEE}.`,
});

// ---- reading words ---------------------------------------------------------------------------------

const STACK_SUBCOMMANDS = new Set(
  "init add push pull sync rebase submit merge unstack link checkout view up down top bottom alias feedback".split(
    " ",
  ),
);
const EXTENSION_ALLOWED = new Set(["list", "ls", "search", "browse"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const INTERPRETERS = new Set("node nodejs python python3 perl ruby php deno bun".split(" "));
// Words that may stand before a command: it is still the command that runs.
const PREFIXES = new Set(
  "env sudo doas command exec time nohup nice ionice builtin xargs stdbuf timeout watch then do else elif if while until ! {".split(
    " ",
  ),
);
const ASSIGNMENT = /^[A-Za-z_]\w*=/;
const DURATION = /^\d+(\.\d+)?[smhd]?$/;

/** A text with the quotes, backticks, backslashes, carets and line continuations a shell drops. */
const flat = (text) => text.replace(/[\\`^]\r?\n/g, "").replace(/\$(?=['"])|['"\\`^]/g, "");

// gh stack, gh extension (anything but list), gh alias set, and the extension's binary, as text:
// a space, a comma or a bracket between the words, so a `["gh", "stack"]` argument list is found too.
const STACK_TEXT = new RegExp(
  [
    String.raw`(?<![\w-])gh(?:\.exe)?[\s,\[\]]+(?:stack|extensions?[\s,\[\]]+(?:install|upgrade|remove|exec|create)|ext[\s,\[\]]+(?:install|upgrade|remove|exec|create)|alias[\s,\[\]]+(?:set|import))(?![\w-])`,
    String.raw`(?<![\w-])gh-stack(?:\.exe)?(?![\w-])`,
  ].join("|"),
  "i",
);

const sticky = (word) => word !== undefined && !word.text.startsWith("-");
const firstWord = (words, from = 0) => words.slice(from).find(sticky);

// Commands that take another command (or the text of one) as their argument, besides the
// evaluators of block-dangerous-git (eval, shells, ssh, pwsh, cmd, ...) and the prefix words above.
const WRAPPERS = new Set(
  "busybox toybox su runuser setsid chroot unshare nsenter flock parallel script strace ltrace fakeroot systemd-run tmux screen at npx pnpx bunx".split(
    " ",
  ),
);
const PACKAGE_RUNNERS = /^(pnpm|npm|yarn|bun)$/;
const RUNS_NEXT = /^(exec|dlx|x)$/;
// `find -exec CMD ...`: the word after the flag is a command wherever `find` stands.
const EXEC_FLAG = /^-(exec|execdir|ok|okdir)$/;

/** Whether the word at `k`, standing where a command may stand, hands the words after it a command. */
function launches(words, k, here) {
  if (EXEC_FLAG.test(words[k].text)) {
    return true;
  }
  if (!here) {
    return false;
  }
  const name = base(words[k]);
  return (
    evaluates(words, k) ||
    WRAPPERS.has(name) ||
    (PACKAGE_RUNNERS.test(name) && RUNS_NEXT.test(words[k + 1]?.text ?? ""))
  );
}

/**
 * Where in `words` a command may run: at the start after prefixes, or anywhere after a word that
 * launches a command (ssh, eval, a shell, `find -exec`, `su -c`, ...).
 */
function positions(words) {
  const out = [];
  let launched = false;
  for (let k = 0; k < words.length; k += 1) {
    const here = launched || leading(words, k);
    if (here) {
      out.push(k);
    }
    if (launches(words, k, here) && !launched) {
      launched = true;
      out.launchedAt = k;
    }
  }
  return out;
}

function leading(words, k) {
  for (let i = 0; i < k; i += 1) {
    const text = words[i].text;
    const previous = words[i - 1]?.text ?? "";
    if (
      PREFIXES.has(base(words[i])) ||
      ASSIGNMENT.test(text) ||
      text.startsWith("-") ||
      previous.startsWith("-") ||
      (DURATION.test(text) && /^(timeout|nice|sleep|watch)$/.test(base(words[0])))
    ) {
      continue;
    }
    return false;
  }
  return true;
}

// ---- git: the branch a command acts on ---------------------------------------------------------------

function git(dir, args) {
  const result = spawnSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    timeout: GIT_TIMEOUT,
    windowsHide: true,
  });
  return result.status === 0 ? result.stdout.trim() : "";
}

/** The branch checked out in `dir`, or "" when it is detached or not a checkout. */
const branchIn = (dir) => git(dir, ["symbolic-ref", "--short", "-q", "HEAD"]);

/** Every string in the gh-stack state file of the repository `dir` is in. */
function stateNames(dir) {
  const common = git(dir, ["rev-parse", "--git-common-dir"]);
  if (common === "") {
    return new Set();
  }
  try {
    const path = join(resolve(dir, common), "gh-stack");
    if (statSync(path).size > STATE_MAX) {
      return new Set();
    }
    const names = new Set();
    const walk = (value) => {
      if (typeof value === "string") {
        names.add(value);
      } else if (value && typeof value === "object") {
        Object.values(value).forEach(walk);
      }
    };
    walk(JSON.parse(readFileSync(path, "utf8")));
    return names;
  } catch {
    return new Set();
  }
}

const isLayer = (name, dir) => LAYER_BRANCH.test(name) || stateNames(dir).has(name);

/** The layer branch checked out in one of `dirs`, or "". */
function layerCheckedOut(dirs) {
  for (const dir of dirs) {
    const branch = branchIn(dir);
    if (branch !== "" && isLayer(branch, dir)) {
      return branch;
    }
  }
  return "";
}

// ---- the commands ------------------------------------------------------------------------------------

const GIT_ARG_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--config-env",
]);
const PUSH_VALUE_LONG = new Set(["repo", "receive-pack", "exec", "push-option", "o"]);

function longOption(name) {
  const is = (word, least) => name.length >= least && word.startsWith(name);
  return {
    force: name.length >= 3 && ("force".startsWith(name) || name.startsWith("force")),
    delete: is("delete", 2),
    everything: is("all", 2) || is("branches", 1) || is("mirror", 1) || is("prune", 3),
    deleting: is("mirror", 1) || is("prune", 3),
  };
}

function refusePush(args, ctx) {
  let forcing = false;
  let deleting = false;
  let everything = false;
  let odd = false;
  const positional = [];
  // Words an option takes as its value (`-o x`, `--repo x`) are read as refspecs too: a combined
  // `-fo origin stack/eff-01` leaves the layer where git reads the remote, and a word that is not
  // a branch cannot match a layer, so reading more words only adds denials.
  const values = [];
  for (let i = 0; i < args.length; i += 1) {
    const { text } = args[i];
    if (text === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (text.startsWith("--")) {
      const [name] = text.slice(2).split("=");
      const option = longOption(name);
      forcing ||= option.force;
      deleting ||= option.delete || option.deleting;
      everything ||= option.everything;
      if (PUSH_VALUE_LONG.has(name) && !text.includes("=") && args[i + 1]) {
        i += 1;
        values.push(args[i]);
      }
    } else if (/^-[A-Za-z]/.test(text)) {
      const letters = text.slice(1);
      forcing ||= letters.includes("f");
      deleting ||= letters.includes("d");
      if (letters.endsWith("o") && args[i + 1]) {
        i += 1;
        values.push(args[i]);
      }
    } else {
      positional.push(args[i]);
    }
  }
  const targets = [];
  let rewrites = forcing || deleting;
  for (const ref of [...positional, ...values]) {
    if (ref.odd) {
      odd = true;
      continue;
    }
    let spec = ref.text;
    if (spec.startsWith("+")) {
      rewrites = true;
      spec = spec.slice(1);
    }
    const colon = spec.indexOf(":");
    rewrites ||= colon === 0;
    targets.push((colon < 0 ? spec : spec.slice(colon + 1)).replace(/^refs\/heads\//, ""));
  }
  if (!rewrites) {
    return "";
  }
  // A pattern refspec (`refs/heads/*:refs/heads/*`, `:refs/heads/*`) reaches every branch.
  if (everything || odd || targets.some((name) => /[*?[]/.test(name))) {
    return "force";
  }
  const needsCurrent = positional.length <= 1 || targets.includes("HEAD");
  if (needsCurrent) {
    if (ctx.unsure || layerCheckedOut(ctx.dirs) !== "") {
      return "force";
    }
  }
  return targets.some((name) => name !== "HEAD" && ctx.dirs.some((dir) => isLayer(name, dir)))
    ? "force"
    : "";
}

const AMEND = /^--am(e(n(d)?)?)?$/;

function refuseGit(args, ctx) {
  const dirs = [...ctx.dirs];
  let unsure = ctx.unsure;
  let i = 0;
  for (; i < args.length; i += 1) {
    const { text, odd } = args[i];
    if (!text.startsWith("-")) {
      break;
    }
    // --git-dir and --work-tree point git at another checkout: its branch is not read here.
    if (/^--(git-dir|work-tree)(=|$)/.test(text)) {
      unsure = true;
    }
    if (GIT_ARG_FLAGS.has(text)) {
      const value = args[i + 1];
      if (text === "-C") {
        if (value === undefined || value.odd) {
          unsure = true;
        } else {
          const at = ctx.dirs.length;
          for (let d = 0; d < at; d += 1) {
            dirs[d] = resolve(ctx.dirs[d], value.text);
          }
        }
      }
      i += 1;
    } else if (odd) {
      unsure = true;
    }
  }
  let sub = args[i];
  if (sub === undefined) {
    return "";
  }
  if (sub.odd || !/^[A-Za-z][\w-]*$/.test(sub.text)) {
    // A directory or option split by a variable (`-C ${DIR} push`): the subcommand is the first
    // push or commit after it, and the directory is not known.
    unsure = true;
    const found = args.slice(i).findIndex((word) => word.text === "push" || word.text === "commit");
    if (found < 0) {
      // The verb itself is unreadable (`git $SUB`): it can be a push or an amend.
      return sub.odd ? "unreadable" : "";
    }
    i += found;
    sub = args[i];
  }
  const here = { ...ctx, dirs, unsure };
  const rest = args.slice(i + 1);
  if (sub.text === "push") {
    return refusePush(rest, here);
  }
  if (sub.text === "commit" && rest.some((word) => AMEND.test(word.text))) {
    return unsure || layerCheckedOut(dirs) !== "" ? "amend" : "";
  }
  return "";
}

function refuseGh(args) {
  let i = 0;
  while (args[i]?.text.startsWith("-")) {
    i += /^(-R|--repo|--hostname)$/.test(args[i].text) ? 2 : 1;
  }
  const sub = args[i];
  if (sub === undefined) {
    return "";
  }
  if (sub.odd) {
    return "unreadable";
  }
  const name = sub.text.toLowerCase();
  const next = firstWord(args, i + 1);
  if (name === "stack") {
    return "stack";
  }
  if (name === "extension" || name === "extensions" || name === "ext") {
    return next === undefined || EXTENSION_ALLOWED.has(next.text.toLowerCase()) ? "" : "extension";
  }
  if (name === "alias") {
    return next && (next.odd || /^(set|import)$/i.test(next.text)) ? "alias" : "";
  }
  if (name === "pr" && next?.odd) {
    return "unreadable";
  }
  if (name === "pr" && next?.text.toLowerCase() === "edit") {
    return args.slice(i + 1).some((word) => /^(-B|--base)(=|$|[^-])/.test(word.text)) ? "base" : "";
  }
  return "";
}

function refuseAt(words, k, ctx) {
  const name = base(words[k]);
  const args = words.slice(k + 1);
  if (
    words[k].odd &&
    !/^\$\(/.test(words[k].text) &&
    /^stack$/i.test(firstWord(args)?.text ?? "")
  ) {
    return "stack";
  }
  if (name === "gh") {
    return refuseGh(args);
  }
  if (name === "gh-stack") {
    return "stack";
  }
  if (name === "gs") {
    const sub = firstWord(args);
    return sub && STACK_SUBCOMMANDS.has(sub.text) ? "stack" : "";
  }
  if (name === "git") {
    return refuseGit(args, ctx);
  }
  return "";
}

// ---- script files ------------------------------------------------------------------------------------

const isStackScript = (path) => /(^|[\\/])scripts[\\/]stack\.mjs$/.test(path);

/** The script file a command runs: `bash x.sh`, `source x`, `. x`, or a path as the command. */
function scriptOf(words, k) {
  const word = words[k];
  const name = base(word);
  if (SHELLS.has(name) || name === "source" || word.text === ".") {
    const args = words.slice(k + 1);
    return args.some((a) => /^-[A-Za-z]*c/.test(a.text)) ? null : firstWord(args);
  }
  return /[\\/]/.test(word.text) && !word.odd ? word : null;
}

function readScript(word, ctx, explicit) {
  if (word.odd) {
    return { text: null };
  }
  for (const dir of ctx.dirs) {
    const path = isAbsolute(word.text) ? word.text : resolve(dir, word.text);
    try {
      const info = statSync(path);
      if (!info.isFile() || isStackScript(path)) {
        continue;
      }
      if (info.size > SCRIPT_MAX) {
        return explicit ? { tooLarge: true } : { text: null };
      }
      const text = readFileSync(path, "utf8");
      return text.includes("\0") ? { text: null } : { text, path };
    } catch {}
  }
  return { text: null };
}

// ---- the whole command -------------------------------------------------------------------------------

// An unreadable word is one the reader marks `odd` that holds a `$` or a backtick: a variable
// (`$CMD`, `${CMD}`) or a command substitution (`$(...)`, backticks). What it stands for is not
// known when the command is read, so it can be `gh`, `stack`, `push` or a whole command. A glob
// alone (`*`, a case pattern) is not one.
const EXPANSION = /[$`]/;
// PowerShell reads `$x = ...`, `$a -eq $b` and `$f.Name` as an assignment, a comparison and a
// property, never as a command to run. The same words in Bash would run `$x`; they are exempt only
// in these exact shapes, which cannot name a command with an argument.
const ASSIGN_OPERATOR = /^([-+*/%]|\?\?)?=$/;
const COMPARISON =
  /^-(eq|ne|gt|lt|ge|le|like|notlike|match|notmatch|contains|notcontains|in|notin|is|isnot|as|and|or|xor|not|replace|split|join)$/i;
const PROPERTY = /^\$[A-Za-z_]\w*(\.\w+)+$/;
const WINDOWS_VARIABLE = /%[A-Za-z_]\w*%/;

function powershellUse(words, k) {
  const next = words[k + 1]?.text;
  return (
    (next !== undefined &&
      (ASSIGN_OPERATOR.test(next) || COMPARISON.test(next) || next === "in")) ||
    (PROPERTY.test(words[k].text) && (next === undefined || next === "}"))
  );
}
const CODE_FLAG = /^(-[A-Za-z]*[ecpE]|--eval|--print)$/;

/**
 * The categorical rule: a command that puts an unreadable word where a command may stand, or hands
 * one to a word that runs a command, is denied as unreadable. Where a command may stand is what
 * positions() says: the start after prefixes (`$CMD`, `sudo $CMD`, `timeout 60 $CMD`, `command $CMD`),
 * and everything after a word that launches one (`eval`, a shell, ssh and its options, pwsh, `find
 * -exec`, `su -c`, `busybox sh -c`). A word that only assigns (`NAME=$X`) is the one exception: the
 * name before the `=` is written out, so the assignment runs nothing. It may refuse a command that
 * is legitimate (`eval "$(ssh-agent -s)"`, `ssh -i "$KEY" host`, `bash "$SCRIPT"`); the answer is to
 * write the command out. That is a deliberate trade: stricter, never looser.
 */
function runsUnreadable(words, { open, powershell }) {
  const where = positions(words);
  // An assignment before the command (`FOO=$X cmd`) runs nothing. After a launcher the same shape
  // is an option value (`ssh -o RemoteCommand=$CMD host`), which can be the command.
  const launchedAt = where.launchedAt ?? words.length;
  for (const k of where) {
    const word = words[k];
    if (
      word.odd &&
      EXPANSION.test(word.text) &&
      !(k < launchedAt && ASSIGNMENT.test(word.text)) &&
      !(k < launchedAt && powershellUse(words, k)) &&
      // In the PowerShell tool a statement that starts with `$name` is a value, not a command to
      // run, unless `&` runs it: the rule block-dangerous-git.mjs reads it by.
      !(
        powershell &&
        k === words.findIndex((w) => !ASSIGNMENT.test(w.text)) &&
        open !== "&" &&
        /^\$[A-Za-z_]/.test(word.raw)
      )
    ) {
      return true;
    }
  }
  // `cmd /c %CMD%`: a variable of cmd.exe is not a `$` word, so the reader does not mark it.
  const cmd = where.find((k) => base(words[k]) === "cmd");
  if (cmd !== undefined && words.slice(cmd + 1).some((word) => WINDOWS_VARIABLE.test(word.text))) {
    return true;
  }
  // An interpreter run on code held in a variable: the word after its code flag is unreadable.
  return where.some((k) => {
    if (!INTERPRETERS.has(base(words[k]))) {
      return false;
    }
    const args = words.slice(k + 1);
    const at = args.findIndex((arg) => CODE_FLAG.test(arg.text));
    return at >= 0 && args[at + 1]?.odd === true;
  });
}

const inline = (words) =>
  words.some((word) => INTERPRETERS.has(base(word))) &&
  words.some((word) => /^(-[A-Za-z]*[ecpE]|--eval|--print|eval)$/.test(word.text));

/**
 * Whether a command the reader found runs as a command. The reader also reads every quoted or
 * shell-like word as commands of its own (`rm "$DIR"` gives a lone `$DIR`), so a nested command
 * counts only where its text stood where a command runs in the command around it (`bash -c '$CMD'`)
 * or inside a `$(...)` or backtick substitution (`echo $($CMD)`).
 */
function runsAsCommand(entry, index) {
  const level = entry.depth ?? 0;
  if (level === 0) {
    return true;
  }
  const first = entry.words[0].text;
  const key = `${level}\0${first}`;
  if (!index.memo.has(key)) {
    // Only the level above can hold the word, and only if it is a command that runs itself.
    const { runs, substitutions } = carriers(index, level - 1);
    const inside = !/^(\$\(|`)/.test(first);
    index.memo.set(
      key,
      first !== "" &&
        ([...runs].some((text) => text.startsWith(first)) ||
          (inside && [...substitutions].some((text) => text !== first && text.includes(first)))),
    );
  }
  return index.memo.get(key);
}

/** The distinct texts at one level where a command runs, and the substitutions among its words. */
function carriers(index, level) {
  if (!index.carry.has(level)) {
    const runs = new Set();
    const substitutions = new Set();
    for (const other of index.byLevel.get(level) ?? []) {
      if (!runsAsCommand(other, index)) {
        continue;
      }
      for (const k of positions(other.words)) {
        // An unreadable word at a position is judged on its own: it either denies, or is exempt
        // (`$x = 1`), and then the re-reads of it are not commands.
        if (!(other.words[k].odd && EXPANSION.test(other.words[k].text))) {
          runs.add(other.words[k].text);
        }
      }
      for (const word of other.words) {
        if (/\$\(|`/.test(word.text)) {
          substitutions.add(word.text);
        }
      }
    }
    index.carry.set(level, { runs, substitutions });
  }
  return index.carry.get(level);
}

/** The commands the reader found, by nesting level, for runsAsCommand. */
function indexOf(read) {
  const byLevel = new Map();
  for (const entry of read) {
    if (entry.words.length > 0) {
      const level = entry.depth ?? 0;
      if (!byLevel.has(level)) {
        byLevel.set(level, []);
      }
      byLevel.get(level).push(entry);
    }
  }
  return { byLevel, memo: new Map(), carry: new Map() };
}

function analyse(text, ctx, depth) {
  let read;
  try {
    read = commands(text, 0, false, true);
    if (read.some(({ words }) => words.some((_, k) => evaluates(words, k)))) {
      read = commands(text, 0, false, false);
    }
  } catch {
    return STACK_TEXT.test(flat(text)) ? "stack" : "";
  }
  const state = { dirs: [...ctx.dirs], unsure: ctx.unsure };
  const index = indexOf(read);
  let searchText = false;
  for (const entry of read) {
    const { words } = entry;
    if (words.length === 0) {
      continue;
    }
    if (words.some((_, k) => evaluates(words, k)) || inline(words)) {
      searchText = true;
    }
    // GIT_DIR and GIT_WORK_TREE (set here, or exported for a later command) move git to another
    // checkout, so the branch it acts on is not read.
    if (words.some((word) => /^GIT_(DIR|WORK_TREE)(=|$)/.test(word.text))) {
      state.unsure = true;
    }
    // A specific reason wins over "unreadable": `$GH stack push` is a stack command.
    // Only the typed command: a script file is read for stack commands, not for variables (a file
    // run as a path can be JavaScript or Python, which is not shell).
    const unreadable =
      depth === 0 &&
      runsUnreadable(words, { open: entry.open, powershell: ctx.powershell }) &&
      runsAsCommand(entry, index);
    if (/^(cd|pushd|chdir)$/.test(base(words[0]))) {
      const target = firstWord(words, 1);
      if (target === undefined || target.odd || target.text === "-") {
        state.unsure = true;
      } else {
        state.dirs = [...new Set([...ctx.dirs, resolve(state.dirs.at(-1), target.text)])];
      }
      continue;
    }
    for (const k of positions(words)) {
      const why = refuseAt(words, k, state);
      if (why !== "") {
        return why;
      }
      const script = depth < 2 ? scriptOf(words, k) : null;
      if (script) {
        const explicit =
          SHELLS.has(base(words[k])) || base(words[k]) === "source" || words[k].text === ".";
        const found = readScript(script, state, explicit);
        if (found.tooLarge) {
          return "script";
        }
        if (found.text !== null && found.text !== undefined) {
          if (STACK_TEXT.test(flat(found.text))) {
            return "stack";
          }
          // The script runs in the caller's directory, so its branch is the caller's.
          const inner = analyse(found.text, { dirs: state.dirs, unsure: state.unsure }, depth + 1);
          if (inner !== "") {
            return inner;
          }
        }
      }
    }
    if (unreadable) {
      return "unreadable";
    }
  }
  return searchText && STACK_TEXT.test(flat(text)) ? "stack" : "";
}

/**
 * @param {string} reading the hook payload (JSON)
 * @param {{ root?: string }} [options]
 * @returns {string | null} the reason it denies, or null
 */
export function judge(reading, { root = process.cwd() } = {}) {
  let command;
  let cwd = root;
  let powershell = false;
  try {
    const payload = JSON.parse(shellValue(reading));
    powershell = payload.tool_name === "PowerShell";
    command = shellValue(String(payload.command ?? payload.tool_input?.command ?? ""));
    if (typeof payload.cwd === "string" && payload.cwd !== "") {
      cwd = payload.cwd;
    }
  } catch {
    return null;
  }
  if (command === "") {
    return null;
  }
  let why;
  try {
    why = analyse(command, { dirs: [resolve(cwd)], unsure: false, powershell }, 0);
  } catch {
    why = STACK_TEXT.test(flat(command)) ? "stack" : "";
  }
  return why === "" ? null : REASONS[why];
}

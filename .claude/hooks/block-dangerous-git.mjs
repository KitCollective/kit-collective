// Factory ratchet: deny destructive git commands.
// The reader below gives a verdict: `allow`, or `deny`. It fails closed: it allows only shapes it
// knows. It reads the command into words the way the shell would (quotes and backslashes removed,
// a backslash-newline joined) and splits it into commands at `;`, `&`, `|`, newlines and
// parentheses, keeping what ended each one. A word that holds spaces (`bash -c "..."`), a `$(...)`
// and a here-document are read again as commands. Any word named git (any folder, any case, with or
// without .exe) is git. See docs/agents/error-ratcheting.md item 1 for the rules; a command built
// while it runs, a script file and config already in a file are not seen.
import { ere, grep, shellValue } from "./lib/hook-text.mjs";

const PROTECTED = /^(main|master|development|staging|production|release\/.*)$/;
// Set when the line pushes: the pre-push hook then has to run as it is. Reset for each command.
let PUSHES = false;
// git --list-cmds=main on Git 2.5x, without push (read below) and without ALWAYS_DENIED. Any other
// subcommand may be an alias, and an alias may be a push.
const GIT_COMMANDS = new Set(
  (
    "add am annotate apply archive backfill bisect blame branch bugreport bundle cat-file check-attr " +
    "check-ignore check-mailmap check-ref-format checkout checkout--worker checkout-index cherry " +
    "cherry-pick citool clean clone column commit commit-graph commit-tree config count-objects " +
    "credential credential-cache credential-cache--daemon credential-store credential-wincred " +
    "describe diagnose diff diff-files diff-index diff-pairs diff-tree difftool difftool--helper " +
    "fast-export fast-import fetch fetch-pack filter-branch fmt-merge-msg for-each-ref format-patch " +
    "format-rev fsck fsck-objects fsmonitor--daemon gc get-tar-commit-id grep gui gui--askpass " +
    "gui--askyesno gui.tcl hash-object help history hook http-fetch imap-send " +
    "index-pack init init-db interpret-trailers last-modified log ls-files ls-remote ls-tree mailinfo " +
    "mailsplit maintenance merge merge-base merge-file merge-index merge-octopus merge-one-file " +
    "merge-ours merge-recursive merge-recursive-ours merge-recursive-theirs merge-resolve " +
    "merge-subtree merge-tree mergetool mktag mktree multi-pack-index mv name-rev notes pack-objects " +
    "pack-redundant pack-refs patch-id pickaxe prune prune-packed pull quiltimport range-diff " +
    "read-tree rebase reflog refs remote " +
    "repack replace replay repo request-pull rerere reset restore rev-list rev-parse " +
    "revert rm send-email sh-i18n--envsubst shortlog show show-branch show-index show-ref " +
    "sparse-checkout stage stash status stripspace submodule submodule--helper survey switch " +
    "symbolic-ref tag unpack-file unpack-objects update update-index update-ref update-server-info " +
    "url-parse var verify-commit verify-pack " +
    "verify-tag version web--browse whatchanged worktree write-tree"
  ).split(" "),
);
// Ends and servers of the push transport, and commands that run git again under another word:
// each updates a ref in another repository without the word push. The list in
// docs/agents/error-ratcheting.md item 1 is this one; a test compares them.
const ALWAYS_DENIED = new Set([
  "cvsserver",
  "daemon",
  "for-each-repo",
  "http-backend",
  "http-push",
  "p4",
  "receive-pack",
  "remote-ext",
  "remote-fd",
  "remote-ftp",
  "remote-ftps",
  "remote-http",
  "remote-https",
  "send-pack",
  "shell",
  "subtree",
  "svn",
  "upload-archive",
  "upload-archive--writer",
  "upload-pack",
]);
// Options that name the program run at the other end of the transport.
const FAR_PROGRAM = /^--(upload-pack|receive-pack)(=|$)/;
const GIT_FLAGS = new Set([
  "--no-pager",
  "-p",
  "--paginate",
  "-P",
  "--no-replace-objects",
  "--bare",
  "--literal-pathspecs",
  "--glob-pathspecs",
  "--noglob-pathspecs",
  "--icase-pathspecs",
  "--no-optional-locks",
  "--no-advice",
  "--no-lazy-fetch",
  "--version",
  "-v",
  "--help",
  "-h",
  "--exec-path",
  "--html-path",
  "--man-path",
  "--info-path",
]);
const GIT_ARG_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--list-cmds",
  "--attr-source",
]);
// The only keys a -c (or clone --config) may set.
const SAFE_CONFIG =
  /^(user\.(name|email)|core\.(autocrlf|symlinks|quotepath|longpaths|safecrlf|filemode|ignorecase)|color\..+|advice\..+|init\.defaultbranch|(commit|tag)\.gpgsign|gc\.auto|maintenance\.auto)$/i;
// Keys a git config write may not touch; reading them stays allowed.
const CONFIG_WRITE_BAD = /^(alias|push|include|includeif|branch|remote)(\.|$)|^help\.autocorrect$/i;
const CONFIG_READ = new Set([
  "--get",
  "--get-all",
  "--get-regexp",
  "--get-urlmatch",
  "-l",
  "--list",
  "get",
  "list",
]);
const CONFIG_WRITE = new Set([
  "--add",
  "--unset",
  "--unset-all",
  "--replace-all",
  "--rename-section",
  "--remove-section",
  "set",
  "unset",
  "rename-section",
  "remove-section",
]);
// Words that may stand before git in a push: shell keywords, a PowerShell assignment, `env`.
const PUSH_PREFIX = new Set([
  "{",
  "!",
  "then",
  "do",
  "else",
  "elif",
  "if",
  "while",
  "until",
  "time",
  "nohup",
  "command",
  "exec",
  "sudo",
  "env",
  ".",
  "=",
]);
// Words before git that are not prose: then git is a command and its subcommand must be git's own.
const RUNNERS = new Set([
  ...PUSH_PREFIX,
  "xargs",
  "timeout",
  "nice",
  "ionice",
  "stdbuf",
  "watch",
  "ssh",
  "parallel",
  "strace",
  "script",
  "unbuffer",
  "chronic",
  "cmd",
  "start",
  "call",
  "find",
  "saps",
  "icm",
  "wsl",
  "bash",
  "sh",
  "zsh",
  "dash",
  "ksh",
  "pwsh",
  "powershell",
  "iex",
  "eval",
  "source",
]);
// Commands that run text as a command: given anything not literal, the reader cannot see it.
const EVALUATORS = new Set([
  "eval",
  "iex",
  "invoke-expression",
  "bash",
  "sh",
  "zsh",
  "dash",
  "ksh",
  "pwsh",
  "powershell",
  "cmd",
  "source",
  "start-process",
  "saps",
  "invoke-command",
  "icm",
  "start-job",
  "ssh",
  "wsl",
]);
export const evaluates = (words, k) =>
  EVALUATORS.has(base(words[k])) || (k === 0 && words[k].text === ".");
const BOUNDARY = new Set(["", ";", "&", "|", "\n"]);
const PUSH_LONG = {
  "dry-run": 0,
  porcelain: 0,
  tags: 0,
  "follow-tags": 0,
  atomic: 0,
  signed: 0,
  "set-upstream": 0,
  thin: 0,
  quiet: 0,
  verbose: 0,
  progress: 0,
  verify: 0,
  ipv4: 0,
  ipv6: 0,
  delete: 0,
  "push-option": 1,
  "recurse-submodules": 1,
  all: -1,
  branches: -1,
  mirror: -1,
  prune: -1,
  force: -1,
  "force-with-lease": -1,
  "force-if-includes": -1,
  repo: -1,
  "receive-pack": -1,
  exec: -1,
};
const PUSH_SHORT = "nuqvd46";
const QUOTE = String.fromCharCode(39);
// Variables that move where git reads config or finds its programs, set in any shell on the line.
const NAMES =
  "GIT_CONFIG\\w*|HOME|XDG_CONFIG_HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|GIT_DIR|GIT_COMMON_DIR|GIT_EXEC_PATH";
// The ways a shell sets one of `names`: an assignment, `${NAME:=x}`, `$env:NAME`, a command that
// reads or declares it (`read NAME`, `printf -v NAME`), or the .NET call.
const setters = (names) => [
  new RegExp(`(^|[\\s;&|(){"${QUOTE}\`]|env:[\\\\/]?)(${names})\\}?\\s*\\+?=`, "i"),
  new RegExp(`(^|[^$\\w{])env:[\\\\/]?(${names})\\b`, "i"),
  new RegExp(`\\$\\{(${names}):?=`, "i"),
  new RegExp(
    `\\b(read|printf|for|select|getopts|mapfile|readarray|declare|typeset|export|local|readonly|setx|set)\\b[^;&|\\n]*?(^|[\\s"${QUOTE}=])(${names})\\b`,
    "i",
  ),
  /SetEnvironmentVariable/i,
];
const SETS_VARIABLE = setters(NAMES);
// Variables that decide which node the pre-push hook finds and what it loads, set on a push line.
const HOOK_VARIABLE = setters("PATH|NODE_OPTIONS|NODE_PATH");
// Text the reader cannot read as words: built or decoded while it runs, or a PowerShell block comment.
const RUNTIME =
  /scriptblock\]::create|frombase64string|\b(pwsh|powershell)(\.exe)?\b[^;&|\n]*\s[-\/]e(?!x)[a-z]*\b/i;

// Commands that only print or search their words: a command quoted in them is text, not run.
const DATA = new Set([
  "cat",
  "echo",
  "printf",
  "grep",
  "egrep",
  "fgrep",
  "rg",
  "findstr",
  "write-output",
  "write-host",
  "select-string",
  "sls",
]);
const GIT_DATA = new Set([
  "commit",
  "tag",
  "log",
  "show",
  "grep",
  "notes",
  "stash",
  "merge",
  "shortlog",
]);
// Commands that add words to the command they run.
const APPENDERS = new Set(["xargs", "parallel", "find"]);
// Words that may stand before a `[[` that starts a command.
const TEST_LEAD = new Set(["if", "elif", "while", "until", "!", "then", "do", "else", "{"]);
const shellish = (t) => /[\s;&|()<>`$]/.test(t);
/** A command whose words are only printed or searched: not piped on, and nothing adds words. */
const dataCommand = (words, close) => {
  if (close === "|" || words.some((w) => APPENDERS.has(base(w)))) return false;
  const first = base(words[0]);
  if (DATA.has(first)) return true;
  const sub = words.slice(1).find((w) => !w.text.startsWith("-"));
  return first === "git" && !!sub && GIT_DATA.has(sub.text);
};

/**
 * Splits shell text into commands: { words, open, close, input, depth, wrapped }; a word is
 * { text, raw, odd }. `wrapped`: read from a quoted word that more words follow, where the command
 * around it may join them on (`pwsh -c "..." x`, `ssh h "..." x`).
 */
export function commands(text, depth, wrapped, trust) {
  const out = [];
  let words = [];
  let word = null;
  let drop = false;
  let open = "";
  let input = false;
  let test = false;
  const heredocs = [];
  const nested = (inner, wrap) => {
    if (depth < 4) out.push(...commands(inner, depth + 1, wrapped || wrap, trust));
  };
  const start = (i) => {
    word ??= { text: "", raw: "", odd: false, at: i };
  };
  const end = (i) => {
    if (word) {
      word.raw = text.slice(word.at, i);
      // `[` and `[[` alone are the test command, not a pattern. Between a `[[` that starts a
      // command and its `]]`, `&&`, `||`, `<`, `>` and parentheses are operators of the test.
      if (word.raw === "[" || word.raw === "[[") word.odd = false;
      if (!drop) {
        if (word.raw === "[[" && words.every((w) => TEST_LEAD.has(w.raw))) test = true;
        if (word.raw === "]]") test = false;
        words.push(word);
      } else if (shellish(word.text)) nested(word.text, true);
      drop = false;
    }
    word = null;
  };
  const split = (i, close) => {
    end(i);
    if (words.length) {
      out.push({ words, open, close, input, depth, wrapped });
      // A quoted word is read as commands. In a data command it is text, and only a `$(...)` or
      // backtick in it runs. Elsewhere it is wrapped unless it is the last word, not piped on and
      // nothing adds words after it.
      const data = trust && dataCommand(words, close);
      const adds = words.some((w) => APPENDERS.has(base(w)));
      words.forEach((w, k) => {
        if (!shellish(w.text) || (data && !/\$\(|`/.test(w.text))) return;
        nested(w.text, !data && (adds || close === "|" || k < words.length - 1));
      });
      for (const doc of heredocs) if (doc.words === words) doc.data = data;
    }
    words = [];
    open = close;
    input = false;
    drop = false;
    test = false;
  };
  const single = (i, c) => {
    end(i);
    words.push({ text: c, raw: c, odd: false });
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === "\\") {
      if (text[i + 1] === "\n") {
        i += 1;
        continue;
      }
      if (text[i + 1] === "\r" && text[i + 2] === "\n") {
        i += 2;
        continue;
      }
      start(i);
      if (i + 1 < text.length) word.text += text[++i];
    } else if (c === QUOTE) {
      start(i);
      const close = text.indexOf(QUOTE, i + 1);
      if (close < 0) {
        word.odd = true;
        word.text += text.slice(i + 1);
        i = text.length;
      } else {
        word.text += text.slice(i + 1, close);
        i = close;
      }
    } else if (c === '"') {
      start(i);
      let j = i + 1;
      for (; j < text.length && text[j] !== '"'; j += 1) {
        if (text[j] === "$" || text[j] === "`") word.odd = true;
        if (text[j] === "\\" && '$`"\\\n'.includes(text[j + 1] ?? "")) {
          j += 1;
          if (text[j] === "\n") continue;
        }
        word.text += text[j];
      }
      if (j >= text.length) word.odd = true;
      i = j;
    } else if ((c === "$" && text[i + 1] === "(") || c === "`") {
      // A command substitution (or a PowerShell escape): one unreadable word, its inside read as commands.
      let j = i + 1;
      if (c === "`") j = text.indexOf("`", j);
      else
        for (let depthOpen = 0; j < text.length; j += 1) {
          if (text[j] === "(") depthOpen += 1;
          if (text[j] === ")" && --depthOpen === 0) break;
        }
      if (j < 0 || j >= text.length) j = text.length;
      start(i);
      word.odd = true;
      word.text += text.slice(i, j + 1);
      nested(text.slice(i + (c === "`" ? 1 : 2), j), false);
      i = j;
    } else if (c === "$" || c === "*" || c === "?" || c === "[") {
      start(i);
      word.odd = true;
      word.text += c;
    } else if (c === "{" || c === "}") {
      // A brace is its own word, except a reflog `@{...}` and an empty `{}`.
      const reflog = c === "{" && word?.text.endsWith("@") && /^\{[\w-]+\}/.exec(text.slice(i));
      if (reflog) {
        word.text += reflog[0];
        i += reflog[0].length - 1;
      } else if (c === "{" && text[i + 1] === "}") {
        start(i);
        word.text += "{}";
        i += 1;
      } else single(i, c);
    } else if (c === "#" && !word) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i += 1;
    } else if (test && "&|()<>".includes(c)) {
      end(i);
    } else if (c === ">" || c === "<" || (c === "&" && text[i + 1] === ">")) {
      if (word && /^\d+$/.test(word.text)) word = null;
      else end(i);
      const op = /^(&>>?|<<<|<<-?|<>|[<>][&|>]?)/.exec(text.slice(i))[0];
      const empty = op === "<" && /^[ \t]*\/dev\/null(?![^\s;&|)])/.test(text.slice(i + 1));
      if (op.startsWith("<") && !empty) input = true;
      i += op.length - 1;
      if (op === "<<" || op === "<<-") {
        // A here-document: its delimiter is the next word, its body the lines after this one.
        const m = /^[ \t]*([^\s;&|<>()]+)/.exec(text.slice(i + 1));
        heredocs.push({
          tabs: op === "<<-",
          delim: m ? m[1].replace(/["\\]/g, "").split(QUOTE).join("") : null,
          words,
          data: false,
        });
        if (m) i += m[0].length;
      } else {
        drop = true;
      }
    } else if (c === "|" && text[i + 1] === "|") {
      // `||` runs the next command after this one ends, as `;` does; nothing is piped.
      split(i, ";");
      i += 1;
    } else if (c === "|" && text[i + 1] === "&") {
      // `|&` pipes output and errors on.
      split(i, "|");
      i += 1;
    } else if (c === ";" && text[i + 1] === ";") {
      // `;;` ends a case arm: what follows up to `)` is a pattern, not a command.
      split(i, ";;");
      i += 1;
    } else if (c === "\n" || c === ";" || c === "&" || c === "|" || c === "(" || c === ")") {
      split(i, c);
      if (c === "\n" && heredocs.length) {
        for (const doc of heredocs.splice(0)) {
          const body = [];
          let at = i + 1;
          while (at <= text.length) {
            const eol = text.indexOf("\n", at);
            const line = text.slice(at, eol < 0 ? text.length : eol).replace(/\r$/, "");
            at = eol < 0 ? text.length + 1 : eol + 1;
            if ((doc.tabs ? line.replace(/^\t+/, "") : line) === doc.delim) break;
            body.push(line);
          }
          i = at - 1;
          // The body of a here-document fed to a data command (`cat <<EOF`) is text.
          if (!doc.data) nested(body.join("\n"), false);
        }
      }
    } else if (/\s/.test(c)) {
      end(i);
    } else {
      start(i);
      word.text += c;
    }
  }
  split(text.length, "");
  return out;
}

export const base = (w) =>
  w.text
    .split(/[\\/]/)
    .pop()
    .toLowerCase()
    .replace(/\.(exe|cmd|bat|com)$/, "");
const isProse = (w) =>
  !w.odd && /^[A-Za-z][A-Za-z\u2019.,:;!?]*$/.test(w.text) && !RUNNERS.has(w.text.toLowerCase());

/** A push word: plain characters, or one whole quoted run of them; a brace only in `@{...}`. */
function safeWord(raw) {
  if (
    /^"[A-Za-z0-9._\/:+=~-]+"$/.test(raw) ||
    new RegExp(`^${QUOTE}[A-Za-z0-9._/:+=~-]+${QUOTE}$`).test(raw)
  )
    return true;
  return /^[A-Za-z0-9._\/:+=-][A-Za-z0-9._\/:+=~@-]*$/.test(raw.replace(/@\{[\w-]+\}/g, "@"));
}

function prefixOk(words, k) {
  const w = words[k];
  if (PUSH_PREFIX.has(w.text.toLowerCase()) && !w.odd) return true;
  if (/^\$[\w:]+$/.test(w.raw) && words[k + 1]?.text === "=") return true;
  return !w.odd && /^[A-Za-z_]\w*=[A-Za-z0-9._\/:-]*$/.test(w.raw);
}

/** Why the push arguments are refused, or "" when they are a known, safe shape. */
function refusePush(args) {
  const positional = [];
  let del = false;
  let options = true;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i].text;
    if (options && a === "--") {
      options = false;
      continue;
    }
    if (options && a.startsWith("--")) {
      const [raw, value] = a.slice(2).split(/=(.*)/s);
      const negated = raw.startsWith("no-") && !(raw in PUSH_LONG);
      const name = negated ? raw.slice(3) : raw;
      const hits =
        name in PUSH_LONG ? [name] : Object.keys(PUSH_LONG).filter((k) => k.startsWith(name));
      if (name === "" || hits.length !== 1 || PUSH_LONG[hits[0]] < 0) return "option";
      if (hits[0] === "verify" && negated) return "hook";
      if (hits[0] === "delete") del = !negated;
      if (PUSH_LONG[hits[0]] === 1 && value === undefined && !negated) i += 1;
      continue;
    }
    if (options && a.startsWith("-")) {
      for (let k = 1; k < a.length || k === 1; k += 1) {
        const f = a[k];
        if (f === "o") {
          if (k === a.length - 1) i += 1;
          break;
        }
        if (!f || !PUSH_SHORT.includes(f)) return "option";
        if (f === "d") del = true;
      }
      continue;
    }
    positional.push(a);
  }
  const refspecs = positional.slice(1);
  if (positional.some((p) => p.startsWith("+"))) return "force";
  for (let k = 0; k < refspecs.length; k += 1) {
    const r = refspecs[k];
    if (r === "tag" && !del) {
      k += 1;
      continue;
    }
    const parts = r.split(":");
    if (parts.length > 2) return "refspec";
    const dst = del ? r : parts[parts.length - 1];
    if (!/^[A-Za-z0-9._\/~^@{}+-]*$/.test(parts[0]) || !/^[A-Za-z0-9._\/+-]+$/.test(dst))
      return "refspec";
    const branch = dst
      .replace(/\/+/g, "/")
      .replace(/^\//, "")
      .replace(/^(refs\/)?heads\//, "")
      .toLowerCase();
    if (PROTECTED.test(branch)) return "protected";
    // A named destination HEAD is HEAD on the remote, which points at its default branch.
    if (branch === "head" && (del || parts.length === 2)) return "protected";
  }
  return "";
}

/** A push (git at words[g], its subcommand at words[s]) passes only whole, unwrapped, in safe words. */
function refusePushCommand(cmd, g, s) {
  const { words } = cmd;
  PUSHES = true;
  if (cmd.wrapped) return "wrapped";
  if (!BOUNDARY.has(cmd.open) || !BOUNDARY.has(cmd.close) || cmd.input) return "boundary";
  for (let k = 0; k < g; k += 1) if (!prefixOk(words, k)) return "prefix";
  for (let k = g + 1; k < words.length; k += 1)
    if (words[k].odd || !safeWord(words[k].raw)) return "unreadable";
  return refusePush(words.slice(s + 1));
}

function refuseConfig(args) {
  if (args.some((w) => w.odd)) return true;
  const texts = args.map((w) => w.text);
  const positional = texts.filter((t) => !t.startsWith("-"));
  if (texts.some((t) => t === "-e" || t === "--edit") || positional[0] === "edit") return true;
  // A read flag, or one key and nothing else, is a read unless a write flag stands beside it.
  if (
    !texts.some((t) => CONFIG_WRITE.has(t)) &&
    (texts.some((t) => CONFIG_READ.has(t)) || positional.length === 1)
  )
    return false;
  return texts.some((t) => CONFIG_WRITE_BAD.test(t.replace(/^--[\w-]+=/, "")));
}

/** Whether a config write would move git away from the pre-push hook; installing it passes. */
function unhooks(args) {
  const texts = args.map((w) => w.text);
  const positional = texts.filter((t) => !t.startsWith("-"));
  if (
    !texts.some((t) => CONFIG_WRITE.has(t)) &&
    (texts.some((t) => CONFIG_READ.has(t)) || positional.length === 1)
  )
    return false;
  const section = texts.some((t) => /^(--)?(remove|rename)-section$/.test(t));
  if (section) return positional.some((t) => t.toLowerCase() === "core");
  if (!texts.some((t) => /^core\.hookspath$/i.test(t))) return false;
  const rest = texts.filter((t) => t !== "--local");
  return !(rest.length === 2 && /^core\.hookspath$/i.test(rest[0]) && rest[1] === ".githooks");
}

function refuseCloneConfig(args) {
  for (let k = 0; k < args.length; k += 1) {
    const t = args[k].text;
    let key = null;
    if (t === "-c" || t === "--config") key = args[k + 1]?.text ?? "";
    else if (t.startsWith("--config=")) key = t.slice(9);
    else if (/^-[A-Za-z]*c/.test(t)) return true;
    if (key !== null && !SAFE_CONFIG.test(key.split("=")[0])) return true;
  }
  return false;
}

/**
 * Why a command is refused, or "". `powershell`: the PowerShell tool, where a statement that starts
 * with `$x` is a value, not a command.
 */
function refuse(cmd, powershell) {
  const { words } = cmd;
  // A command word built while it runs: `$g up`, or `$(...)` whose output is the command. Leading
  // `NAME=value` words are assignments, not the command word. PowerShell reads a `$x` that starts
  // a statement as a value, unless `&` calls it. A pattern between `;;` and `)` is a case pattern.
  const at = words.findIndex((w) => !/^[A-Za-z_]\w*\+?=/.test(w.raw));
  const head = words[at];
  const value =
    (powershell && cmd.open !== "&" && /^\$[A-Za-z_]/.test(head?.raw ?? "")) ||
    (cmd.open === ";;" && cmd.close === ")");
  if (
    cmd.depth === 0 &&
    head?.odd &&
    !value &&
    !(at === 0 && words[1]?.text === "=") &&
    !/^\$(LASTEXITCODE|\?)$/i.test(head.raw)
  )
    return "unreadable";
  for (let k = 0; k < words.length; k += 1) {
    // A shell that a pipe feeds, as the command or after a runner, runs text the reader never sees.
    const piped = cmd.open === "|" && words.slice(0, k).every((w) => RUNNERS.has(base(w)));
    if (
      evaluates(words, k) &&
      (cmd.close === "(" || piped || words.slice(k + 1).some((w) => w.odd))
    )
      return "unreadable";
  }
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w.odd && words[i + 1]?.text === "push") return "unreadable";
    // `"git"push`: PowerShell may end the command name at the quote.
    const quoted = new RegExp(`^(["${QUOTE}])([^"${QUOTE}]*)\\1.`).exec(w.raw);
    if (quoted && base({ text: quoted[2] }) === "git") return "unreadable";
    const dashed = /^git-(.+)$/.exec(base(w));
    if (dashed && (dashed[1] === "push" || ALWAYS_DENIED.has(dashed[1]))) {
      if (ALWAYS_DENIED.has(dashed[1])) return "transport";
      const why = refusePushCommand(cmd, i, i);
      if (why) return why;
      continue;
    }
    if (w.odd || base(w) !== "git") continue;
    if (cmd.close === "(") return "boundary";
    let j = i + 1;
    for (; j < words.length && words[j].text.startsWith("-"); j += 1) {
      if (words[j].odd) return "unreadable";
      const [opt, value] = words[j].text.split(/=(.*)/s);
      if (GIT_FLAGS.has(opt) && value === undefined) continue;
      if (!GIT_ARG_FLAGS.has(opt) || ((opt === "-C" || opt === "-c") && value !== undefined))
        return "option";
      const arg = value !== undefined ? { text: value, odd: false } : words[++j];
      if (!arg) return "option";
      if (opt === "-c" && (arg.odd || !SAFE_CONFIG.test(arg.text.split("=")[0]))) return "config";
    }
    const sub = words[j];
    if (!sub) continue;
    if (sub.odd || /\s/.test(sub.text)) return "unreadable";
    if (ALWAYS_DENIED.has(sub.text.toLowerCase())) return "transport";
    if (sub.text === "push") {
      const why = refusePushCommand(cmd, i, j);
      if (why) return why;
      continue;
    }
    const rest = words.slice(j + 1);
    const far = (t) =>
      FAR_PROGRAM.test(t) ||
      (/^--exec(=|$)/.test(t) && sub.text !== "rebase") ||
      (/^-[A-Za-z]*u/.test(t) && (sub.text === "clone" || sub.text === "ls-remote"));
    if (rest.some((a) => far(a.text))) return "transport";
    if (sub.text === "config" && unhooks(rest)) return "hook";
    if (sub.text === "config" && refuseConfig(rest)) return "config";
    if (sub.text === "clone" && refuseCloneConfig(rest)) return "config";
    if (!GIT_COMMANDS.has(sub.text) && !words.slice(0, i).some(isProse)) return "alias";
  }
  return "";
}

function refusal(command, powershell) {
  PUSHES = false;
  if (SETS_VARIABLE.some((re) => re.test(command))) return "variable";
  if (RUNTIME.test(command)) return "runtime";
  if (/<#/.test(command) && /git/i.test(command)) return "comment";
  // Printed text is data only while nothing on the line runs text: `... | sh`, `. <(...)`.
  let read = commands(command, 0, false, true);
  if (read.some(({ words }) => words.some((_, k) => evaluates(words, k))))
    read = commands(command, 0, false, false);
  for (const cmd of read) {
    const why = refuse(cmd, powershell);
    if (why) return why;
  }
  return PUSHES && HOOK_VARIABLE.some((re) => re.test(command)) ? "hook" : "";
}

// The one force-push that is allowed: the rebase push of an agent's own claude/ branch, leased on
// the exact commit it was last seen at. The command must be exactly
//   git push --force-with-lease=<branch>:<40-char sha> origin HEAD:<branch>
// with the same <branch> twice, starting with `claude/`, only `A-Za-z0-9._/-`, no `..`, no trailing
// slash, and a sha of 40 lower-case hex. Anything else falls through to the checks below and is
// denied. main, development and release branches cannot start with `claude/`, so they stay blocked.
const LEASED_PUSH = /^git push --force-with-lease=([^ :]+):([^ ]+) origin HEAD:([^ ]+)$/u;

function leasedPush(command) {
  const match = LEASED_PUSH.exec(command);
  if (!match) {
    return false;
  }
  const [, lease, sha, dest] = match;
  return (
    lease === dest &&
    dest.startsWith("claude/") &&
    /^[A-Za-z0-9._/-]+$/.test(dest) &&
    !dest.includes("..") &&
    !dest.endsWith("/") &&
    /^[0-9a-f]{40}$/.test(sha)
  );
}

const MESSAGE =
  "BLOCKED: destructive git. Do not force-push, hard-reset, clean -f, or delete branches. File a signal-up triage file (docs/agents/signal-up.md) if this block is wrong.";
const HOOK_MESSAGE =
  "BLOCKED: this would skip or unhook the pre-push hook that keeps private material out of the public repository (no --no-verify, no other core.hooksPath than .githooks, no PATH or NODE_OPTIONS on a push line).";

const PATTERNS = [
  String.raw`git[[:space:]]+push[[:space:]]+.*--force`,
  String.raw`git[[:space:]]+push[[:space:]]+-f\b`,
  String.raw`push[[:space:]]+--force`,
  String.raw`git[[:space:]]+reset[[:space:]]+--hard`,
  String.raw`reset[[:space:]]+--hard`,
  String.raw`git[[:space:]]+clean[[:space:]]+-fd`,
  String.raw`git[[:space:]]+clean[[:space:]]+-f\b`,
  String.raw`git[[:space:]]+branch[[:space:]]+-D\b`,
  String.raw`git[[:space:]]+checkout[[:space:]]+\.`,
  String.raw`git[[:space:]]+restore[[:space:]]+\.`,
].map((pattern) => ere(pattern));

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  let command;
  let powershell;
  try {
    const j = JSON.parse(shellValue(reading));
    command = String(j.command ?? j.tool_input?.command ?? "");
    powershell = j.tool_name === "PowerShell";
  } catch {
    return null;
  }
  let verdict = "deny";
  try {
    const why = refusal(command, powershell);
    verdict = why === "hook" ? "hook" : why ? "deny" : "allow";
  } catch {}
  // The command as the patterns read it: as bash held it.
  const written = shellValue(command);
  if (written === "" && verdict === "allow") {
    return null;
  }
  if (leasedPush(written)) {
    return null;
  }
  if (verdict === "hook") {
    return HOOK_MESSAGE;
  }
  // Every command the reader above does not accept.
  if (verdict !== "allow" || grep(written, ...PATTERNS)) {
    return MESSAGE;
  }
  return null;
}

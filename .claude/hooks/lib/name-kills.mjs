#!/usr/bin/env node
// Ratchet (harness-v2/48): several sessions share one machine, so a session stops only processes
// it started, by their id. `taskkill /IM node.exe` or `pkill node` stops the others' too.
//
// It does not look for kills by name; it allows a short list of forms and denies the rest.
// 1. Text no reading can see is denied, whatever it names: PowerShell -EncodedCommand (-e, -ec,
//    -enc, ...), meaning such a flag anywhere in a command that names pwsh or powershell, and a
//    Bash $'...' with \x, \u or an octal escape.
// 2. A command that names no stop word is allowed. Stop words, any case, as a word of their own
//    (not glued to letters, digits, `_` or `-`, not before a file extension other than .exe):
//    the tools in STOP_WORDS below, and delete beside wmic or Win32_Process; looked for as
//    written and with quotes (and the `$` before one), backslashes, backticks, `^` and line
//    continuations taken out (`p\kill`, `pk""ill`, ``Sto`p-Process``).
// 3. A command that names one must read under a tiny grammar: words (plain, '...', "..."), the
//    separators ; && || | & and newlines, # comments, output redirects, and a heredoc with a
//    quoted delimiter (its body is text). Anything else is denied, never interpreted: ( ) { }, a
//    backtick outside single quotes, $( and ${ also in double quotes, Bash $'...' and $"...",
//    input redirects, other heredocs, PowerShell here-strings, --% and a # inside a word, open
//    quotes, smart quotes, a carriage return (PowerShell ends a line there, Bash does not),
//    other control characters and whitespace. Outside quotes a Bash backslash must be a line
//    continuation; in PowerShell it is text. A Bash command is read as Bash, a PowerShell one as
//    PowerShell, any other as both.
// 4. Every command in it must then be one of:
//    - kill <pid>, kill -9|-KILL|-15|-TERM|-2|-INT <pid>, kill -0 <pid>, kill -s 0 <pid>,
//      taskkill[.exe] with one /PID <pid> and optionally /F (/, // or -; not /T, which also stops
//      the children), Stop-Process -Id <pid> with optionally -Force; the command word exactly
//      that, <pid> a number written out;
//    - a command that cannot run its arguments: echo, grep, cat, head, tail, wc, ls, cd, pwd,
//      sleep, true, Write-Output, Write-Host, Select-String, Set-Location, Start-Sleep;
//    - git commit, tag, log, add, status, diff, show or push (optionally after -C <dir>), or gh
//      pr or issue, with no stop word in any word but, for git commit, tag and log and for gh,
//      the value of -m, -am, --message, --grep, --title or --body (also --x=value). A quoted
//      heredoc body is text for every command.
//    So sudo, env, xargs, find -exec, eval, sh -c, ssh, watch, trap, printf, git -c and other
//    git or gh commands, a loop, a path or variable as the command, a variable or list as the
//    id, and a pipe into a shell are denied.
//
// Not seen: a name built at run time (`& ('pk'+'ill')`, `node -e`, base64 a program decodes), a
// variable, glob or brace expansion that makes a name, a script file, an alias. Not covered: a
// tool stopping its own services (systemctl, Stop-Service, docker stop, pm2 stop). Not a sandbox.
// Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny. A crash prints no
// verdict, which the runner denies.
import { readFileSync } from "node:fs";

// Every tool made for stopping processes. A tool that stops its own services is not one.
const STOP_WORDS = [
  "kill pkill killall killall5 skill slay xkill rkill fkill killport kill-port fuser",
  "kill-server kill-session taskkill tskill pskill pskill64 stop-process spps",
  "remove-wmiobject rwmi remove-ciminstance rcim invoke-wmimethod iwmi invoke-cimmethod icim",
  "closemainwindow terminate",
].join(" ");
const STOP = new RegExp(
  `(?<![\\w-])(?:${STOP_WORDS.replaceAll(" ", "|")})(?![\\w-])(?!\\.(?!exe(?![\\w-]))\\w)`,
  "i",
);
// `delete` stops a process only where WMI is the one deleting.
const WMI = /(?<![\w-])(?:wmic|win32_process)(?![\w-])/i;
const DELETE = /(?<![\w-])delete(?![\w-])/i;
const ANSI_C = /\$'(?:[^'\\]|\\.)*?\\[xuU0-7]/s;
const POWERSHELL = /(?<![\w-])(?:pwsh|powershell)(?![\w-])/i;
// A flag as PowerShell takes it: -, --, / or a typographic dash, at the start of an argument.
const FLAG = /(?<![^\s'",(=])(?:--?|\/|[–-―])([a-z]+)/gi;
// A control character (a carriage return too: PowerShell ends a line there, Bash does not), or a
// smart quote or space that PowerShell reads as a quote or a blank.
const CONTROL = /[^\t\n\x20-\x7e\u00a0-\uffff]/;
const UNUSUAL = /[\u00a0\u1680\u2000-\u200b\u2018-\u201f\u2028\u2029\u202f\u205f\u3000\ufeff]/;
const HEREDOC = /<<(-?)[ \t]*(['"])([\w.-]+)\2(?=[\s;|&>]|$)/y;
const REDIRECT = /&?>[>|]?(&[\d-])?/y;
const CONTINUATION = /\\\n/y;
const QUOTES = {
  bash: { "'": /'([^']*)'/y, '"': /"((?:[^"\\$`]|\\[\s\S]|\$(?![({]))*)"/y },
  pwsh: { "'": /'((?:[^']|'')*)'/y, '"': /"((?:[^"`$]|""|\$(?![({]))*)"/y },
};

const PID = /^[1-9][0-9]*$/;
const SIGNALS = new Set(["-9", "-KILL", "-15", "-TERM", "-2", "-INT", "-0"]);
const NEUTRAL = new Set(
  "echo grep cat head tail wc ls cd pwd sleep true write-output write-host select-string set-location start-sleep".split(
    " ",
  ),
);
// The subcommands of git and gh allowed beside a stop word; true where a message may name one.
const SUBCOMMANDS = {
  git: {
    commit: true,
    tag: true,
    log: true,
    add: false,
    status: false,
    diff: false,
    show: false,
    push: false,
  },
  gh: { pr: true, issue: true },
};
const MESSAGE = new Set(["-m", "-am", "--message", "--grep", "--title", "--body"]);

const flat = (text) => text.replace(/[\\`^]\r?\n/g, "").replace(/\$(?=['"])|['"\\`^]/g, "");
// A text as written and as a shell may join it.
const views = (text) => [text, flat(text)];
const namesStop = (text) =>
  views(text).some((t) => STOP.test(t) || (WMI.test(t) && DELETE.test(t)));
const sticky = (regex, text, at) => {
  regex.lastIndex = at;
  return regex.exec(text);
};

const encodes = ([, flag]) =>
  flag.toLowerCase() === "ec" || "encodedcommand".startsWith(flag.toLowerCase());

/**
 * Whether `text` holds an encoded PowerShell command or a Bash $'...' with \x, \u or octal. The
 * flag counts wherever it stands in a text that names PowerShell: no reading of where the
 * launcher's arguments end.
 */
function unreadable(text) {
  const encoded =
    views(text).some((t) => POWERSHELL.test(t)) &&
    views(text).some((t) => [...t.matchAll(FLAG)].some(encodes));
  return encoded || ANSI_C.test(text);
}

/** The commands in `text` as lists of words, or null when the tiny grammar cannot read it. */
function commands(text, grammar) {
  const bash = grammar === "bash";
  const list = [];
  const heredocs = [];
  let words = [];
  let word = null;
  let target = false; // the next word is a redirect's file
  const endWord = () => {
    if (word !== null && !target) {
      words.push(word);
    } else if (word !== null) {
      target = false;
    }
    word = null;
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    const heredoc = c === "<" && bash && !target ? sticky(HEREDOC, text, i) : null;
    let match;
    if (c === "\n" || c === ";" || c === "|" || (c === "&" && next !== ">")) {
      endWord();
      if (target) {
        return null;
      }
      list.push(words);
      words = [];
      i += (c === "|" || c === "&") && next === c ? 2 : 1;
      i = c === "\n" ? bodies(text, i, heredocs.splice(0)) : i;
    } else if (c === " " || c === "\t") {
      endWord();
      i += 1;
    } else if (c === "#" && word === null) {
      const end = text.indexOf("\n", i);
      i = end === -1 ? text.length : end;
    } else if (heredoc) {
      endWord();
      heredocs.push({ delimiter: heredoc[3], tabs: heredoc[1] === "-" });
      i += heredoc[0].length;
    } else if (c === ">" || (c === "&" && bash)) {
      if (target || (word !== null && !(bash ? /^\d+$/ : /^(\d+|\*)$/).test(word))) {
        endWord();
      }
      word = null;
      match = sticky(REDIRECT, text, i);
      i += match[0].length;
      target = !match[1];
    } else if (c === "'" || c === '"') {
      match = sticky(QUOTES[grammar][c], text, i);
      if (!match) {
        return null;
      }
      const body = !bash
        ? match[1].replaceAll(c + c, c)
        : c === '"'
          ? match[1].replace(/\\(["\\$`\n])/g, (_, kept) => (kept === "\n" ? "" : kept))
          : match[1];
      word = (word ?? "") + body;
      i += match[0].length;
    } else if (c === "\\" && bash) {
      match = sticky(CONTINUATION, text, i);
      if (!match) {
        return null;
      }
      i += match[0].length;
    } else if (
      "(){}`<".includes(c) ||
      (bash && c === "$" && (next === "'" || next === '"')) ||
      (!bash && (c === "#" || text.startsWith("--%", i))) ||
      (!bash && c === "@" && (next === "'" || next === '"'))
    ) {
      // $'...' and $"..." quote differently; in PowerShell a # inside a word and --% change how
      // the rest is read; @'...' is a here-string
      return null;
    } else {
      word = (word ?? "") + c;
      i += 1;
    }
    if (i < 0) {
      return null;
    }
  }
  endWord();
  list.push(words);
  return target || heredocs.length > 0 ? null : list.filter((command) => command.length > 0);
}

/** The index after the bodies of `heredocs` that start at `i`, or -1 when one is not closed. */
function bodies(text, start, heredocs) {
  let i = start;
  for (const { delimiter, tabs } of heredocs) {
    let line;
    do {
      if (i >= text.length) {
        return -1;
      }
      const end = text.indexOf("\n", i) === -1 ? text.length : text.indexOf("\n", i);
      line = text.slice(i, end);
      line = tabs ? line.replace(/^\t+/, "") : line;
      i = end + 1;
    } while (line !== delimiter);
  }
  return i;
}

/** Whether one command's words are an allowed form. */
function allowed([name, ...args]) {
  const command = name.toLowerCase();
  const lower = args.map((arg) => arg.toLowerCase());
  if (command === "git" || command === "gh") {
    const sub = args[command === "git" && args[0] === "-C" ? 2 : 0];
    if (!Object.hasOwn(SUBCOMMANDS[command], sub ?? "")) {
      return false;
    }
    const messages = SUBCOMMANDS[command][sub];
    for (let at = 0; at < args.length; at += 1) {
      if (messages && MESSAGE.has(args[at])) {
        at += 1;
      } else if (!(messages && MESSAGE.has(args[at].split("=")[0])) && namesStop(args[at])) {
        return false;
      }
    }
    return true;
  }
  if (command === "kill") {
    const [first, second, third] = args;
    return (
      (args.length === 1 && PID.test(first)) ||
      (args.length === 2 && SIGNALS.has(first) && PID.test(second)) ||
      (args.length === 3 && first === "-s" && second === "0" && PID.test(third))
    );
  }
  if (command === "taskkill" || command === "taskkill.exe") {
    const seen = new Set();
    for (let at = 0; at < args.length; at += 1) {
      const flag = /^(?:\/\/?|-)(pid|f)$/.exec(lower[at])?.[1];
      if (!flag || seen.has(flag) || (flag === "pid" && !PID.test(args[++at] ?? ""))) {
        return false;
      }
      seen.add(flag);
    }
    return seen.has("pid");
  }
  if (command === "stop-process") {
    const id = lower[0] === "-force" ? 1 : 0;
    const rest = lower.slice(id + 2);
    const force = id === 0 && rest.length === 1 && rest[0] === "-force";
    return lower[id] === "-id" && PID.test(args[id + 1] ?? "") && (rest.length === 0 || force);
  }
  return NEUTRAL.has(command);
}

const GRAMMARS = { Bash: ["bash"], PowerShell: ["pwsh"] };

/** Why `command` is denied, or null when it is allowed. */
function denial(command, tool) {
  if (unreadable(command)) {
    return "the command holds text no reading can see (PowerShell -EncodedCommand, or a Bash $'...' with \\x, \\u or an octal escape). In a command that names pwsh or powershell, a flag such as -e or -E counts wherever it stands (grep -E too): run that part as its own command";
  }
  if (!namesStop(command)) {
    return null;
  }
  for (const grammar of GRAMMARS[tool] ?? ["bash", "pwsh"]) {
    const odd = CONTROL.test(command) || UNUSUAL.test(command);
    const list = odd ? null : commands(command, grammar);
    if (list === null) {
      return `the command names a stop word and uses ${grammar === "bash" ? "Bash" : "PowerShell"} syntax the guard does not read (a substitution, a group, a backtick, an input redirect, an unquoted heredoc, a here-string, an open quote or an unusual character)`;
    }
    const other = list.find((words) => !allowed(words))?.join(" ");
    if (other !== undefined) {
      return `\`${other.length > 80 ? `${other.slice(0, 80)}...` : other}\` is not an allowed form beside a stop word`;
    }
  }
  return null;
}

const reason = (what) =>
  `BLOCKED: ${what}. Other sessions share this machine. Stop only processes you started ` +
  "yourself, and only by their id. A command that names a process-stopping tool (kill, pkill, " +
  "skill, fuser, taskkill, Stop-Process, Remove-CimInstance, terminate, wmic delete, ...) may " +
  "hold only: kill <pid>, kill -9|-15|-2|-KILL|" +
  "-TERM|-INT <pid>, kill -0 <pid>, kill -s 0 <pid>, taskkill /PID <pid> [/F], " +
  "Stop-Process -Id <pid> [-Force], with <pid> a number written out (not a variable); text " +
  "commands (echo, grep, cat, head, tail, wc, ls, cd, pwd, sleep, Write-Output, " +
  "Select-String); git commit, tag, log, add, status, diff, show or push and gh pr or issue, " +
  "with the word only in -m, --message, --title, --body or a quoted heredoc. Keep the id when you start a process ($! in Bash, Start-Process -PassThru, " +
  "the background task's id) and write it out. Put commit text in a file (-F, --body-file) " +
  "when it needs $( ). harness-v2/48.";

function verdict(permission, message) {
  const body = message
    ? { permission, user_message: message, agent_message: message }
    : { permission };
  process.stdout.write(`${JSON.stringify(body)}\n`);
  process.exit(permission === "allow" ? 0 : 2);
}

let payload;
try {
  payload = JSON.parse(readFileSync(0, "utf8"));
} catch (error) {
  verdict("deny", `BLOCKED: the name-kill guard could not read this payload (${error.message}).`);
}
if (payload === null || typeof payload !== "object") {
  verdict("deny", "BLOCKED: the name-kill guard could not read this payload.");
}
const holder = [payload.tool_input, payload].find(
  (candidate) => candidate && typeof candidate === "object" && Object.hasOwn(candidate, "command"),
);
if (!holder) {
  const monitor = payload.tool_name === "Monitor";
  verdict(
    monitor ? "allow" : "deny",
    monitor ? "" : "BLOCKED: the name-kill guard found no command.",
  );
}
if (typeof holder.command !== "string") {
  verdict("deny", "BLOCKED: the name-kill guard found a command that is not text.");
}
const found = denial(holder.command, payload.tool_name);
if (found) {
  verdict("deny", reason(found));
}
verdict("allow");

#!/usr/bin/env node
// Ratchet (harness-v2/48): deny a shell command that stops processes by name. Several sessions
// share one machine; `taskkill /IM node.exe` or `pkill node` stops theirs too. A process is
// stopped only by its id, by the session that started it.
//
// The command is read as its shell reads it (Bash, PowerShell, and cmd behind `cmd /c`), so a
// name in command position is denied and the same name as text is not: quoted arguments,
// comments, quoted heredoc bodies, PowerShell here-strings, a quoted string that starts a
// PowerShell statement (unless `&` or `.` calls it), and in Bash a `case` pattern, an array
// `x=( )`, a group inside `[[ ]]` and a `(` inside a word stay text. Read as commands: after
// `;` `&&` `||` `|` `&` and newlines, in `( )`, `{ }`, `$( )` and backticks (also inside double
// quotes, a `case` pattern or an array), a `case` arm's body, a function's body, behind wrappers
// (sudo, env, VAR=x, nohup, timeout, time, command, exec, xargs, wsl) and reserved words, in
// `bash -c`, `fish -c`, `cmd /c`, `pwsh -Command` and `-EncodedCommand`, `env -S`, `eval`,
// `Invoke-Expression`, `trap`, `find -exec` (-execdir, -ok, -okdir), `watch`, `ssh host ...`,
// and a heredoc fed to a shell. A pipeline goes on over blank lines and comments after a `|`, and
// onto a next line that starts with `|`. A Bash tool command is read as Bash, a PowerShell one as
// PowerShell, anything else as both.
//
// Denied: pkill, killall, taskkill /IM, taskkill /FI unless the filter is exactly `PID eq <one
// number>` (any case, extra spaces; `PID ne 1234`, a list, a variable or a `/FI` with no value
// is denied), tskill <name>, wmic process ... delete|terminate, Stop-Process (spps, PowerShell's
// kill) -Name or -ProcessName, Stop-Process or kill (either shell) whose target is a plain name
// (`Stop-Process node`, `kill -9 node`), Bash kill with `-1` as a target (after a signal, `--` or
// an id: `kill -9 -1`, `kill -- -1`), which signals every process you own; a first `-1` is SIGHUP
// (`kill -1 1234`), and a kill by id fed by a lookup by name in the same pipeline or argument:
// `kill $(pgrep x)`, `pgrep x | xargs kill`, `Get-Process x | Stop-Process`, `(Get-Process x).Kill()`,
// `Get-Process x | % Kill`, `Get-CimInstance Win32_Process ... | Invoke-CimMethod -MethodName
// Terminate`. PowerShell binds no bare word to -Name (it fails on -InputObject), so
// `Stop-Process node` is denied as an attempt, not as a kill that would happen. A plain name is a
// word of letters, digits, `_`, `.` and `-` that starts with a letter; ids, `$x`, `$( )`, `( )`,
// job specs and `{}` are not. `kill -0`, `-s 0`, `-n 0`, `--signal 0` and `--signal=0` only ask
// whether a process lives, and
// `kill -l` lists signals; neither is a kill.
//
// Not caught: a name or command built at runtime (`$c = 'pkill'; & $c`, `node -e`, a script
// file), splatting (`Stop-Process @args`), a lookup kept in a variable and killed in a later
// statement (`$p = Get-Process x; $p.Kill()`, `for p in $(pgrep x); do kill $p; done`), ids
// parsed from `ps aux | grep` or `tasklist`, text piped into a shell (`echo ... | bash`),
// `start` and `^` escapes in a command word under cmd, and `--%`. The launchers above are a
// closed list: any other program that runs a command for you is not read (`su -c`, `runuser`,
// `script -c`, `parallel`, `tmux`, `screen`, `docker exec`, `kubectl exec`, `make`, package
// scripts, `Start-Process`, `Start-Job`, `Invoke-Command`). This stops the ordinary mistake; it
// is not a sandbox.
//
// Known false denies: the ratchet runner also reads a PowerShell command rewritten, and the
// rewrite drops the quotes around one word, so `$tool = "pkill"` and `"pkill" | Set-Content x`
// are denied there. A Monitor command is read as both shells, so Bash-only text such as a `case`
// pattern or `[[ =~ (a|b) ]]` naming a killer is denied by the PowerShell reading. A Bash word
// followed by `{` is read as a function's name, so `echo { pkill` is denied. `env -S` text is
// read as Bash, though env only splits it into words, so `env -S 'echo a; pkill x'` is denied.
// A variable in a PID filter is denied (`taskkill /FI "PID eq $pid"`); `taskkill /PID $pid` is the
// way. Under `cmd /c` the words after it are joined without their quotes, so a filter given as
// its own shell word (`cmd /c taskkill /FI "PID eq 1234"`) reads as `PID` alone and is denied;
// quote the whole cmd text (`cmd /c 'taskkill /FI "PID eq 1234"'`) or use /PID.
//
// Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny. A payload it cannot
// read is a deny; a crash prints no verdict, which the runner denies.
import { readFileSync } from "node:fs";

const SHELL_GRAMMAR = {
  bash: "bash",
  sh: "bash",
  zsh: "bash",
  dash: "bash",
  ksh: "bash",
  ash: "bash",
  fish: "bash",
  cmd: "cmd",
  powershell: "pwsh",
  pwsh: "pwsh",
};

const RESERVED = {
  bash: new Set(
    "if then else elif fi do done while until for in case esac function select ! { }".split(" "),
  ),
  pwsh: new Set(
    "if elseif else foreach for while do until switch try catch finally return".split(" "),
  ),
  cmd: new Set(["call"]),
};

// Commands that run the rest of their words, with the options that take a value.
const WRAPPERS = {
  sudo: ["-u", "-g", "-C", "-h", "-p", "-U", "-r", "-t", "-D", "-T"],
  doas: ["-u", "-C"],
  env: ["-u", "-C"],
  nohup: [],
  timeout: ["-s", "-k"],
  time: [],
  command: [],
  exec: ["-a"],
  nice: ["-n"],
  ionice: ["-c", "-n"],
  setsid: [],
  stdbuf: ["-i", "-o", "-e"],
  xargs: ["-I", "-n", "-P", "-L", "-d", "-E", "-s", "-a"],
  busybox: [],
  wsl: ["-d", "-u", "--distribution", "--user", "--cd"],
};

// Programs that run their other words as a shell command: the options that take a value, and
// how many words (the host) stand before the command.
const LAUNCHERS = {
  watch: { values: ["-n", "--interval", "-q", "--equexit"], before: 0 },
  ssh: { values: [..."BbcDEeFIiJLlmOoPpQRSWw"].map((letter) => `-${letter}`), before: 1 },
};

// Bash kill's options that take a value, and how many.
const KILL_VALUES = { "-s": 1, "-n": 1, "--signal": 1, "-q": 1, "--queue": 1, "--timeout": 2 };
// Stop-Process's and the common parameters that take a value.
const STOP_VALUES = [
  "id",
  "inputobject",
  "erroraction",
  "warningaction",
  "informationaction",
  "progressaction",
  "errorvariable",
  "warningvariable",
  "informationvariable",
  "outvariable",
  "outbuffer",
  "pipelinevariable",
];
const STOP_VALUE_ALIASES = ["ea", "wa", "infa", "proga", "ev", "wv", "iv", "ov", "ob", "pv"];

/** A word that can only be a process name, not an id, a variable, a job or a substitution. */
const isPlainName = (word) => /^[A-Za-z_][\w.-]*$/.test(word ?? "");

const STOP_PROCESS = new Set(["stop-process", "spps"]);
const GET_PROCESS = new Set(["get-process", "gps"]);

// The characters that end a heredoc's delimiter word.
const DELIMITER_END = " \t\r\n;&|()<>";

// A newline whose next line starts with `|` (PowerShell 7) goes on with the pipeline.
const LEADING_PIPE = /\s*\|(?!\|)/y;
// What may stand before a `case` pattern, and the word that ends the `case`.
const BLANKS = /(?:\s|#[^\n]*)*/y;
const ESAC = /esac(?![^\s;&|()<>])/y;

const base = (word) =>
  word
    .split(/[\\/]/)
    .pop()
    .toLowerCase()
    .replace(/\.(exe|com)$/, "");

/**
 * The words from the command name on: reserved words, assignments and wrappers dropped. `env -S`
 * text goes to `nested` as Bash, with the words after it.
 */
function strip(words, grammar, nested = []) {
  const rest = [...words];
  while (rest.length > 0) {
    const name = base(rest[0]);
    if ((grammar === "bash" && rest[1] === "{") || (grammar === "pwsh" && rest[0] === ".")) {
      // a function's name before its body, PowerShell's `.` call
      rest.shift();
    } else if (RESERVED[grammar].has(rest[0].toLowerCase())) {
      rest.shift();
    } else if (grammar !== "pwsh" && /^[A-Za-z_]\w*=/.test(rest[0])) {
      rest.shift();
    } else if (grammar === "pwsh" && rest[0].startsWith("$") && /^[-+*/]?=$/.test(rest[1] ?? "")) {
      rest.splice(0, 2);
    } else if (Object.hasOwn(WRAPPERS, name)) {
      if (name === "command" && /^-[vV]$/.test(rest[1] ?? "")) {
        return [];
      }
      rest.shift();
      while (rest[0]?.startsWith("-")) {
        const option = rest.shift();
        if (option === "--") {
          break;
        }
        const split = /^(?:-S|--split-string=?)(.*)$/s.exec(name === "env" ? option : "");
        if (split) {
          const text = split[1] || rest.shift() || "";
          nested.push([[text, ...rest].join(" "), "bash"]);
          return [];
        }
        if (WRAPPERS[name].includes(option)) {
          rest.shift();
        }
      }
      if (name === "timeout" && /^\d/.test(rest[0] ?? "")) {
        rest.shift();
      }
    } else {
      return rest;
    }
  }
  return rest;
}

/** `-Name`, `-N`, `-Name:x`, `-ProcessName`: Stop-Process's parameter for a name. */
function isNameParameter(word) {
  const match = /^-([a-z]+)(?::.*)?$/i.exec(word);
  const given = match?.[1].toLowerCase() ?? "";
  return (
    (given.length > 0 && "name".startsWith(given)) ||
    (given.length > 1 && "processname".startsWith(given))
  );
}

const prefixOf = (word, full, shortest = 1) => {
  const given = /^-([a-z]+)$/i.exec(word)?.[1].toLowerCase() ?? "";
  return given.length >= shortest && full.startsWith(given);
};

/** `-Id`, `-ea` and the like: the next word is the parameter's value, not a process. */
const stopTakesValue = (word) =>
  STOP_VALUE_ALIASES.includes(word.slice(1).toLowerCase()) ||
  STOP_VALUES.some((full) => prefixOf(word, full));

/** What a shell's arguments run: [text, grammar] or null. */
function nestedShell(grammar, args) {
  if (grammar === "bash") {
    const at = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/i.test(arg));
    return at === -1 || args[at + 1] === undefined ? null : [args[at + 1], "bash"];
  }
  if (grammar === "cmd") {
    const at = args.findIndex((arg) => /^\/{1,2}[ck]$/i.test(arg));
    return at === -1 ? null : [args.slice(at + 1).join(" "), "cmd"];
  }
  const encoded = args.findIndex(
    (arg) => arg.toLowerCase() === "-ec" || prefixOf(arg, "encodedcommand"),
  );
  if (encoded !== -1 && args[encoded + 1]) {
    return [Buffer.from(args[encoded + 1], "base64").toString("utf16le"), "pwsh"];
  }
  const at = args.findIndex((arg) => prefixOf(arg, "command"));
  return at === -1 ? null : [args.slice(at + 1).join(" "), "pwsh"];
}

/**
 * One command's words: `name` when it stops processes by name, `killer` when it stops one by id,
 * `lookup` when it finds processes by name, `nested` for the commands it runs.
 */
function analyse(words, grammar) {
  const found = { name: null, killer: null, lookup: false, nested: [] };
  const rest = strip(words, grammar, found.nested);
  if (rest.length === 0) {
    return found;
  }
  const name = base(rest[0]);
  const args = rest.slice(1);
  const lower = args.map((arg) => arg.toLowerCase());

  if (Object.hasOwn(SHELL_GRAMMAR, name)) {
    const nested = nestedShell(SHELL_GRAMMAR[name], args);
    if (nested) {
      found.nested.push(nested);
    }
  } else if (Object.hasOwn(LAUNCHERS, name)) {
    const { values, before } = LAUNCHERS[name];
    let at = 0;
    while (args[at]?.startsWith("-")) {
      at += values.includes(args[at]) ? 2 : 1;
    }
    found.nested.push([args.slice(at + before).join(" "), "bash"]);
  } else if (name === "eval" && grammar === "bash") {
    found.nested.push([args.join(" "), "bash"]);
  } else if (name === "invoke-expression" || name === "iex") {
    found.nested.push([args.filter((arg) => !prefixOf(arg, "command")).join(" "), "pwsh"]);
  } else if (name === "trap" && grammar === "bash") {
    const action = args.find((arg) => arg !== "--");
    if (action && !action.startsWith("-")) {
      found.nested.push([action, "bash"]);
    }
  } else if (name === "find") {
    for (let at = 0; at < args.length; at += 1) {
      if (/^-(exec|execdir|ok|okdir)$/.test(args[at])) {
        const end = args.findIndex((arg, j) => j > at && (arg === ";" || arg === "+"));
        const inner = analyse(args.slice(at + 1, end === -1 ? args.length : end), grammar);
        found.name ||= inner.name;
        found.killer ||= inner.killer;
        found.nested.push(...inner.nested);
        at = end === -1 ? args.length : end;
      }
    }
  }

  if (name === "pkill" || name === "killall" || name === "killall5") {
    found.name = name;
  } else if (name === "taskkill") {
    for (let i = 0; i < args.length; i += 1) {
      const option = /^(?:\/{1,2}|-)(im|fi)(?::(.*))?$/i.exec(args[i]);
      if (option?.[1].toLowerCase() === "im") {
        found.name = "taskkill /IM";
      } else if (option && !/^\s*pid\s+eq\s+\d+\s*$/i.test(option[2] ?? args[i + 1] ?? "")) {
        found.name = "taskkill /FI";
      }
    }
    found.killer = "taskkill /PID";
  } else if (name === "tskill") {
    found.name = args[0] && !/^\d+$/.test(args[0]) ? "tskill <name>" : null;
    found.killer = "tskill";
  } else if (name === "wmic" && lower.includes("process")) {
    if (lower.includes("delete") || lower.includes("terminate")) {
      found.name = "wmic process delete";
    }
  } else if (STOP_PROCESS.has(name) || (name === "kill" && grammar === "pwsh")) {
    const positional = args.filter(
      (arg, at) => !arg.startsWith("-") && !stopTakesValue(args[at - 1] ?? ""),
    );
    if (args.some(isNameParameter)) {
      found.name = "Stop-Process -Name";
    } else if (isPlainName(positional[0])) {
      found.name = "Stop-Process <name>";
    }
    found.killer = "Stop-Process";
  } else if (name === "kill") {
    let probe = false;
    let everyone = false;
    const targets = [];
    for (let at = 0; at < args.length; at += 1) {
      const arg = args[at];
      if (/^(-[lLV]|--(list|table|help|version))$/.test(arg)) {
        return found;
      }
      probe ||=
        arg === "-0" ||
        arg === "--signal=0" ||
        (Object.hasOwn(KILL_VALUES, arg) && args[at + 1] === "0");
      if (Object.hasOwn(KILL_VALUES, arg)) {
        at += KILL_VALUES[arg];
      } else if (at > 0 && /^-0*1$/.test(arg)) {
        // only a first `-1` is a signal (SIGHUP); after a signal, `--` or an id it is every process
        everyone = true;
      } else if (!arg.startsWith("-")) {
        targets.push(arg);
      }
    }
    if (!probe) {
      found.name = everyone
        ? "kill -1 (every process you own)"
        : targets.some(isPlainName)
          ? "kill <name>"
          : null;
      found.killer = "kill";
    }
  } else if (name === "%" || name === "foreach-object") {
    found.killer = lower.some((arg) => arg === "kill" || arg === "terminate")
      ? `${name} Kill`
      : null;
  } else if (["invoke-cimmethod", "icim", "invoke-wmimethod"].includes(name)) {
    found.killer = lower.some((arg) => arg.includes("terminate")) ? name : null;
  } else if (["remove-ciminstance", "rcie", "remove-wmiobject", "rwmi"].includes(name)) {
    found.killer = name;
  } else if (name === "pgrep" || name === "pidof") {
    found.lookup = true;
  } else if (GET_PROCESS.has(name) || (name === "ps" && grammar === "pwsh")) {
    found.lookup = !args.some((arg) => /^-id(?::|$)/i.test(arg));
  } else if (["get-ciminstance", "gcim", "get-wmiobject", "gwmi"].includes(name)) {
    found.lookup = lower.some((arg) => arg.includes("win32_process"));
  }
  if (!found.killer && rest.some((word) => /^(\$\S*)?\.(kill|terminate)(\(\))?$/i.test(word))) {
    found.killer = ".Kill()";
  }
  return found;
}

/** Reads shell text as its shell would, recording each kill by name in `sink.hits`. */
class Reader {
  constructor(text, grammar, sink) {
    this.s = text;
    this.i = 0;
    this.g = grammar;
    this.sink = sink;
    this.heredocs = [];
    this.cases = 0;
  }

  /** Reads all of the text; true when it finds processes by name. */
  run(fed) {
    return this.list(null, fed);
  }

  /** Reads the text as the inside of double quotes: only substitutions run. */
  expand(fed) {
    const ctx = { cmd: fresh(), upstream: fed };
    this.quoted(ctx, null);
    return ctx.cmd.lookup;
  }

  /** Commands until `closer` (or the end); true when one of them finds processes by name. */
  list(closer, inherited) {
    const { s } = this;
    const ctx = { cmd: fresh(), upstream: inherited };
    let found = false;
    const endCommand = (pipe) => {
      endWord(ctx.cmd);
      if (ctx.cmd.words.length === 0 && !ctx.cmd.lookup) {
        // a blank line or a comment: a pipeline goes on after it
        ctx.cmd = fresh();
        return;
      }
      if (this.cases > 0 && ctx.cmd.words[0] === "esac") {
        this.cases -= 1;
      }
      const output = this.judge(ctx.cmd, ctx.upstream);
      found ||= output;
      ctx.upstream = pipe ? ctx.upstream || output : inherited;
      ctx.cmd = fresh();
    };
    while (this.i < s.length) {
      const c = s[this.i];
      const next = s[this.i + 1];
      if (c === closer) {
        this.i += 1;
        endCommand(false);
        return found;
      }
      if (this.g === "bash" && ctx.cmd.word === "in" && " \t\r\n".includes(c)) {
        const { words } = ctx.cmd;
        if (words.at(-2) === "case" && strip(words.slice(0, -2), "bash").length === 0) {
          ctx.cmd = fresh();
          this.cases += 1;
          this.pattern();
          continue;
        }
      }
      if (c === " " || c === "\t" || c === "\r") {
        endWord(ctx.cmd);
        this.i += 1;
      } else if (c === "\n") {
        LEADING_PIPE.lastIndex = this.i + 1;
        endCommand(this.heredocs.length === 0 && LEADING_PIPE.test(s));
        this.i += 1;
        this.heredocBodies();
      } else if (c === ";" && this.cases > 0 && (next === ";" || next === "&")) {
        endCommand(false);
        this.i += next === ";" && s[this.i + 2] === "&" ? 3 : 2;
        this.pattern();
      } else if (c === ";") {
        endCommand(false);
        this.i += 1;
      } else if (c === "|") {
        endCommand(next !== "|");
        this.i += next === "|" || next === "&" ? 2 : 1;
      } else if (c === "&" && next === ">" && this.g === "bash") {
        endWord(ctx.cmd);
        this.i += s[this.i + 2] === ">" ? 3 : 2;
        ctx.cmd.skip = true;
      } else if (c === "&") {
        endCommand(false);
        this.i += next === "&" ? 2 : 1;
        ctx.cmd.called = this.g === "pwsh" && next !== "&";
      } else if (
        c === "(" &&
        this.g === "bash" &&
        ((ctx.cmd.word !== null && !RESERVED.bash.has(ctx.cmd.word) && ctx.cmd.word !== "time") ||
          (strip(ctx.cmd.words, "bash")[0] === "[[" && !ctx.cmd.words.includes("]]")))
      ) {
        this.group(ctx);
      } else if (c === "(" || (c === "{" && this.g === "pwsh")) {
        endWord(ctx.cmd);
        this.sub(ctx, c === "(" ? ")" : "}", 1);
      } else if (c === ")" || (c === "}" && this.g === "pwsh")) {
        endCommand(false);
        this.i += 1;
      } else if (c === "<" && next === "#" && this.g === "pwsh") {
        const end = s.indexOf("#>", this.i + 2);
        this.i = end === -1 ? s.length : end + 2;
      } else if ((c === "<" || c === ">") && next === "(" && this.g === "bash") {
        endWord(ctx.cmd);
        this.sub(ctx, ")", 2);
      } else if (c === "<" || c === ">") {
        this.redirect(ctx.cmd);
      } else if (c === "#" && ctx.cmd.word === null && this.g !== "cmd") {
        const end = s.indexOf("\n", this.i);
        this.i = end === -1 ? s.length : end;
      } else {
        this.wordPart(ctx);
      }
    }
    endCommand(false);
    return found;
  }

  /** Reads a nested list (`$( )`, `( )`, `{ }`, backticks) into the current command. */
  sub(ctx, closer, length) {
    this.i += length;
    if (this.list(closer, ctx.upstream)) {
      ctx.cmd.lookup = true;
    }
  }

  /** Bash `x(...)` and `[[ ... (...) ]]`: a pattern, an array or a function's name, as text. */
  group(ctx) {
    let depth = 0;
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (c === "(" || c === ")") {
        depth += c === "(" ? 1 : -1;
        ctx.cmd.word = (ctx.cmd.word ?? "") + c;
        this.i += 1;
        if (depth === 0) {
          return;
        }
      } else {
        this.wordPart(ctx);
      }
    }
  }

  /** A `case` pattern up to its `)`; `esac` is left to be read as a command. */
  pattern() {
    const { s } = this;
    BLANKS.lastIndex = this.i;
    BLANKS.test(s);
    this.i = BLANKS.lastIndex;
    ESAC.lastIndex = this.i;
    if (ESAC.test(s)) {
      return;
    }
    this.i += s[this.i] === "(" ? 1 : 0;
    const ctx = { cmd: fresh(), upstream: false };
    while (this.i < s.length && s[this.i] !== ")") {
      this.wordPart(ctx);
    }
    this.i += 1;
  }

  judge(cmd, fed) {
    // PowerShell: a quoted string that starts a statement is a value, unless `&` or `.` calls it.
    const at = cmd.words.length - strip(cmd.words, this.g).length;
    const value =
      this.g === "pwsh" && !cmd.called && cmd.literal.has(at) && cmd.words[at - 1] !== ".";
    const found = analyse(value ? [] : cmd.words, this.g);
    const feeds = fed || cmd.lookup;
    if (found.name) {
      this.sink.hits.push(found.name);
    } else if (found.killer && feeds) {
      this.sink.hits.push(`${found.killer} on processes found by name`);
    }
    let output = found.lookup || cmd.lookup;
    for (const [text, grammar] of found.nested) {
      output = new Reader(text, grammar, this.sink).run(feeds) || output;
    }
    return output;
  }

  redirect(cmd) {
    const { s } = this;
    if (cmd.word !== null && /^(\d+|\*)$/.test(cmd.word)) {
      cmd.word = null;
    }
    endWord(cmd);
    if (this.g === "bash" && s.startsWith("<<<", this.i)) {
      this.i += 3;
    } else if (this.g === "bash" && s.startsWith("<<", this.i)) {
      this.i += 2;
      const tabs = s[this.i] === "-";
      this.i += tabs ? 1 : 0;
      while (s[this.i] === " " || s[this.i] === "\t") {
        this.i += 1;
      }
      const words = strip(cmd.words, this.g);
      const shell = words.length > 0 ? SHELL_GRAMMAR[base(words[0])] : undefined;
      this.heredocs.push({ ...this.delimiter(), tabs, shell });
      return;
    } else {
      this.i += 1;
      while (this.i < s.length && ">&|".includes(s[this.i])) {
        this.i += 1;
      }
    }
    cmd.skip = true;
  }

  /** A heredoc's delimiter word, and whether it was quoted (then its body is not expanded). */
  delimiter() {
    const { s } = this;
    let text = "";
    let quoted = false;
    while (this.i < s.length && !DELIMITER_END.includes(s[this.i])) {
      const c = s[this.i];
      if (c === "'" || c === '"') {
        const end = s.indexOf(c, this.i + 1);
        const stop = end === -1 ? s.length : end;
        text += s.slice(this.i + 1, stop);
        this.i = stop + 1;
        quoted = true;
      } else if (c === "\\") {
        text += s[this.i + 1] ?? "";
        this.i += 2;
        quoted = true;
      } else {
        text += c;
        this.i += 1;
      }
    }
    return { delim: text, quoted };
  }

  /** The bodies of the heredocs opened on the line that just ended. */
  heredocBodies() {
    const { s } = this;
    while (this.heredocs.length > 0) {
      const { delim, quoted, tabs, shell } = this.heredocs.shift();
      const start = this.i;
      let end = s.length;
      while (this.i < s.length) {
        const newline = s.indexOf("\n", this.i);
        const lineEnd = newline === -1 ? s.length : newline;
        let line = s.slice(this.i, lineEnd).replace(/\r$/, "");
        line = tabs ? line.replace(/^\t+/, "") : line;
        if (line === delim) {
          end = this.i;
          this.i = newline === -1 ? s.length : newline + 1;
          break;
        }
        this.i = newline === -1 ? s.length : newline + 1;
      }
      const body = s.slice(start, end);
      if (shell) {
        new Reader(body, shell, this.sink).run(false);
      } else if (!quoted) {
        new Reader(body, "bash", this.sink).expand(false);
      }
    }
  }

  /** Reads one piece of a word: a character, an escape, a quoted part or a substitution. */
  wordPart(ctx) {
    const { s } = this;
    const c = s[this.i];
    const next = s[this.i + 1];
    const append = (text) => {
      ctx.cmd.word = (ctx.cmd.word ?? "") + text;
    };
    if (this.g === "cmd") {
      if (c === "^") {
        append(next === "\n" || next === undefined ? "" : next);
        this.i += 2;
      } else if (c === '"') {
        const end = s.indexOf('"', this.i + 1);
        append(s.slice(this.i + 1, end === -1 ? s.length : end));
        this.i = end === -1 ? s.length : end + 1;
      } else {
        append(c);
        this.i += 1;
      }
      return;
    }
    const escapeChar = this.g === "bash" ? "\\" : "`";
    if (c === escapeChar) {
      const after = next === "\r" && s[this.i + 2] === "\n" ? 3 : 2;
      if (next !== "\n" && after === 2 && next !== undefined) {
        append(next);
      }
      this.i += after;
    } else if (c === "'") {
      ctx.cmd.quoted ||= ctx.cmd.word === null;
      this.single(append);
    } else if (c === '"') {
      ctx.cmd.quoted ||= ctx.cmd.word === null;
      this.i += 1;
      append("");
      this.quoted(ctx, '"');
    } else if ((c === "$" || (c === "@" && this.g === "pwsh")) && next === "(") {
      append("$()");
      this.sub(ctx, ")", 2);
    } else if (c === "@" && next === "{" && this.g === "pwsh") {
      this.sub(ctx, "}", 2);
    } else if (
      c === "@" &&
      (next === "'" || next === '"') &&
      this.g === "pwsh" &&
      /^[ \t]*\r?\n/.test(s.slice(this.i + 2, this.i + 64))
    ) {
      this.hereString(ctx, next);
    } else if (c === "$" && next === "{") {
      const end = s.indexOf("}", this.i);
      append(s.slice(this.i, end === -1 ? s.length : end + 1));
      this.i = end === -1 ? s.length : end + 1;
    } else if (c === "$" && next === "'" && this.g === "bash") {
      this.i += 2;
      while (this.i < s.length && s[this.i] !== "'") {
        append(s[this.i] === "\\" ? (s[this.i + 1] ?? "") : s[this.i]);
        this.i += s[this.i] === "\\" ? 2 : 1;
      }
      this.i += 1;
    } else if (c === "`" && this.g === "bash") {
      append("``");
      this.sub(ctx, "`", 1);
    } else {
      append(c);
      this.i += 1;
    }
  }

  /** `'...'`: text. PowerShell writes a quote inside as `''`. */
  single(append) {
    const { s } = this;
    let text = "";
    this.i += 1;
    while (this.i < s.length) {
      if (s[this.i] === "'" && this.g === "pwsh" && s[this.i + 1] === "'") {
        text += "'";
        this.i += 2;
      } else if (s[this.i] === "'") {
        this.i += 1;
        break;
      } else {
        text += s[this.i];
        this.i += 1;
      }
    }
    append(text);
  }

  /** The inside of double quotes, up to `end` (null: the end of the text). */
  quoted(ctx, end) {
    const { s } = this;
    const escapeChar = this.g === "bash" ? "\\" : "`";
    const append = (text) => {
      ctx.cmd.word = (ctx.cmd.word ?? "") + text;
    };
    while (this.i < s.length) {
      const c = s[this.i];
      const next = s[this.i + 1];
      if (c === end && !(this.g === "pwsh" && next === '"')) {
        this.i += 1;
        return;
      }
      if (c === end) {
        append('"');
        this.i += 2;
      } else if (c === escapeChar && (this.g === "pwsh" || '"\\$`\n'.includes(next))) {
        append(next === "\n" ? "" : (next ?? ""));
        this.i += 2;
      } else if (c === "$" && next === "(") {
        append("$()");
        this.sub(ctx, ")", 2);
      } else if (c === "`" && this.g === "bash") {
        append("``");
        this.sub(ctx, "`", 1);
      } else {
        append(c);
        this.i += 1;
      }
    }
  }

  /** `@'...'@` is text; `@"..."@` runs its `$( )`. */
  hereString(ctx, quote) {
    const { s } = this;
    const end = s.indexOf(`\n${quote}@`, this.i + 2);
    const stop = end === -1 ? s.length : end;
    if (
      quote === '"' &&
      new Reader(s.slice(this.i + 2, stop), "pwsh", this.sink).expand(ctx.upstream)
    ) {
      ctx.cmd.lookup = true;
    }
    ctx.cmd.word = `${ctx.cmd.word ?? ""}@`;
    this.i = end === -1 ? s.length : end + 3;
  }
}

/**
 * One command being read: `literal` holds the indexes of words that start with a quote, `called`
 * says PowerShell's `&` runs it.
 */
function fresh() {
  return {
    words: [],
    word: null,
    skip: false,
    lookup: false,
    quoted: false,
    literal: new Set(),
    called: false,
  };
}

function endWord(cmd) {
  if (cmd.word !== null) {
    if (cmd.skip) {
      cmd.skip = false;
    } else {
      if (cmd.quoted) {
        cmd.literal.add(cmd.words.length);
      }
      cmd.words.push(cmd.word);
    }
    cmd.word = null;
    cmd.quoted = false;
  }
}

const GRAMMARS = { Bash: ["bash"], PowerShell: ["pwsh"] };

/** The first kill by name in `command`, or null. */
function findNameKill(command, tool) {
  const sink = { hits: [] };
  for (const grammar of GRAMMARS[tool] ?? ["bash", "pwsh"]) {
    new Reader(command, grammar, sink).run(false);
  }
  return sink.hits[0] ?? null;
}

const reason = (what) =>
  `BLOCKED: ${what} stops processes by name, and other sessions share this machine. ` +
  "Stop only processes you started yourself, and only by their id: kill <pid> (Bash), " +
  "Stop-Process -Id <pid> (PowerShell), taskkill /PID <pid> (cmd). Keep the id when you start " +
  "a process ($! in Bash, Start-Process -PassThru, the background task's id). harness-v2/48.";

function verdict(permission, message) {
  const body = message
    ? { permission, user_message: message, agent_message: message }
    : { permission };
  process.stdout.write(`${JSON.stringify(body)}\n`);
  process.exit(permission === "allow" ? 0 : 2);
}

let found;
try {
  const payload = JSON.parse(readFileSync(0, "utf8"));
  const command = payload.command ?? payload.tool_input?.command;
  found = typeof command === "string" && command ? findNameKill(command, payload.tool_name) : null;
} catch (error) {
  verdict("deny", `BLOCKED: the name-kill guard could not read this command (${error.message}).`);
}
if (found) {
  verdict("deny", reason(found));
}
verdict("allow");

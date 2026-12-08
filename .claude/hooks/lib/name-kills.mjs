#!/usr/bin/env node
// Ratchet (harness-v2/48): deny a shell command that stops processes by name. Several sessions
// share one machine; `taskkill /IM node.exe` or `pkill node` stops theirs too. A process is
// stopped only by its id, by the session that started it.
//
// The command is read as its shell reads it (Bash, PowerShell, and cmd behind `cmd /c`), so a
// name in command position is denied and the same name as text is not: quoted arguments,
// comments, quoted heredoc bodies and PowerShell here-strings stay text. Read as commands: after
// `;` `&&` `||` `|` `&` and newlines, in `( )`, `{ }`, `$( )` and backticks (also inside double
// quotes), behind wrappers (sudo, env, VAR=x, nohup, timeout, time, command, exec, xargs, wsl) and
// reserved words, in `bash -c`, `cmd /c`, `pwsh -Command` and `-EncodedCommand`, `eval`,
// `Invoke-Expression`, and a heredoc fed to a shell. A Bash tool command is read as Bash, a
// PowerShell one as PowerShell, anything else as both.
//
// Denied: pkill, killall, taskkill /IM or /FI other than PID, tskill <name>, wmic process ...
// delete|terminate, Stop-Process (spps, PowerShell's kill) -Name or -ProcessName, and a kill by id
// fed by a lookup by name in the same pipeline or argument: `kill $(pgrep x)`,
// `pgrep x | xargs kill`, `Get-Process x | Stop-Process`, `(Get-Process x).Kill()`,
// `Get-CimInstance Win32_Process ... | Invoke-CimMethod -MethodName Terminate`.
//
// Not caught: a name or command built at runtime (`$c = 'pkill'; & $c`, `node -e`, a script
// file), splatting (`Stop-Process @args`), a lookup kept in a variable and killed in a later
// statement (`$p = Get-Process x; $p.Kill()`, `for p in $(pgrep x); do kill $p; done`), ids
// parsed from `ps aux | grep` or `tasklist`, text piped into a shell (`echo ... | bash`),
// Start-Process launching a killer, `start` and `^` escapes in a command word under cmd, and
// `--%`. This stops the ordinary mistake; it is not a sandbox.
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
  env: ["-u", "-C", "-S"],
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

const STOP_PROCESS = new Set(["stop-process", "spps"]);
const GET_PROCESS = new Set(["get-process", "gps"]);

// The characters that end a heredoc's delimiter word.
const DELIMITER_END = " \t\r\n;&|()<>";

const base = (word) =>
  word
    .split(/[\\/]/)
    .pop()
    .toLowerCase()
    .replace(/\.(exe|com)$/, "");

/** The words from the command name on: reserved words, assignments and wrappers dropped. */
function strip(words, grammar) {
  const rest = [...words];
  while (rest.length > 0) {
    const name = base(rest[0]);
    if (RESERVED[grammar].has(rest[0].toLowerCase())) {
      rest.shift();
    } else if (grammar !== "pwsh" && /^[A-Za-z_]\w*=/.test(rest[0])) {
      rest.shift();
    } else if (grammar === "pwsh" && rest[0].startsWith("$") && /^[-+*/]?=$/.test(rest[1] ?? "")) {
      rest.splice(0, 2);
    } else if (grammar !== "pwsh" && Object.hasOwn(WRAPPERS, name)) {
      if (name === "command" && /^-[vV]$/.test(rest[1] ?? "")) {
        return [];
      }
      rest.shift();
      while (rest[0]?.startsWith("-")) {
        const option = rest.shift();
        if (option === "--") {
          break;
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
  const rest = strip(words, grammar);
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
  } else if (name === "eval" && grammar === "bash") {
    found.nested.push([args.join(" "), "bash"]);
  } else if (name === "invoke-expression" || name === "iex") {
    found.nested.push([args.filter((arg) => !prefixOf(arg, "command")).join(" "), "pwsh"]);
  }

  if (name === "pkill" || name === "killall" || name === "killall5") {
    found.name = name;
  } else if (name === "taskkill") {
    for (let i = 0; i < args.length; i += 1) {
      const option = /^(?:\/{1,2}|-)(im|fi)(?::(.*))?$/i.exec(args[i]);
      if (option?.[1].toLowerCase() === "im") {
        found.name = "taskkill /IM";
      } else if (option && !/^\s*pid\s/i.test(option[2] ?? args[i + 1] ?? "")) {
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
    found.name = args.some(isNameParameter) ? "Stop-Process -Name" : null;
    found.killer = "Stop-Process";
  } else if (name === "kill") {
    found.killer = "kill";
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
  if (!found.killer && rest.some((word) => /\.(kill|terminate)$/i.test(word))) {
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
      if (c === " " || c === "\t" || c === "\r") {
        endWord(ctx.cmd);
        this.i += 1;
      } else if (c === "\n") {
        endCommand(false);
        this.i += 1;
        this.heredocBodies();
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

  judge(cmd, fed) {
    const found = analyse(cmd.words, this.g);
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
      this.single(append);
    } else if (c === '"') {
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

function fresh() {
  return { words: [], word: null, skip: false, lookup: false };
}

function endWord(cmd) {
  if (cmd.word !== null) {
    if (cmd.skip) {
      cmd.skip = false;
    } else {
      cmd.words.push(cmd.word);
    }
    cmd.word = null;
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

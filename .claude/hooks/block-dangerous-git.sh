#!/usr/bin/env bash
# Factory ratchet: deny destructive git commands (beforeShellExecution).
# Stdin: Cursor hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.

set -u

allow() { printf '%s\n' '{"permission":"allow"}'; exit 0; }
deny() {
  printf '%s\n' "{\"permission\":\"deny\",\"user_message\":\"$1\",\"agent_message\":\"$1\"}"
  exit 2
}

INPUT=$(cat || true)
# Prints a verdict on the first line (`allow`, or `deny` for a push it does not accept), then the
# command. The verdict comes from reading the command into words the way the shell would: quotes
# and backslashes removed, a backslash-newline joined, `;`, `&`, `|`, `(`, `)` and newlines ending a
# command. A word that holds `$`, a backtick, a glob, a brace list or an unclosed quote is
# unreadable. Any word named git (any folder, any case, with or without .exe) starts git; only git
# options may stand before its subcommand, so `git commit -m "... push ..."` is a commit. A word
# that holds spaces (`bash -c "..."`) and a here-document are read again as commands. Text only:
# a command built at run time, a script file or an alias is not seen.
OUTPUT=$(printf '%s' "$INPUT" | node -e '
const PROTECTED = /^(main|master|development|staging|production|release\/.*)$/;
const BAD_CONFIG = /^(alias\.|remote\.|branch\.|push\.|include\.|includeif\.|help\.autocorrect)/i;
const GIT_OPTION_ARG = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env", "--attr-source", "--list-cmds"]);
const PUSH_LONG = { "dry-run": 0, porcelain: 0, tags: 0, "follow-tags": 0, atomic: 0, signed: 0, "set-upstream": 0, thin: 0, quiet: 0, verbose: 0, progress: 0, verify: 0, ipv4: 0, ipv6: 0, delete: 0, "push-option": 1, "recurse-submodules": 1, all: -1, branches: -1, mirror: -1, prune: -1, force: -1, "force-with-lease": -1, "force-if-includes": -1, repo: -1, "receive-pack": -1, exec: -1 };
const PUSH_SHORT = "nuqvd46";
const QUOTE = String.fromCharCode(39);

/** Splits shell text into commands of words; a word is { text, odd }. */
function commands(text, depth) {
  const out = [];
  let words = [];
  let word = null;
  let drop = false;
  const heredocs = [];
  const start = () => { word ??= { text: "", odd: false, brace: false }; };
  const end = () => {
    if (word) {
      if (word.brace && /,|\.\./.test(word.text)) word.odd = true;
      if (drop) drop = false; else words.push(word);
      if (/\s/.test(word.text) && depth < 4) out.push(...commands(word.text, depth + 1));
    }
    word = null;
  };
  const split = () => { end(); if (words.length) out.push(words); words = []; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === "\\") {
      if (text[i + 1] === "\n") { i += 1; continue; }
      if (text[i + 1] === "\r" && text[i + 2] === "\n") { i += 2; continue; }
      start(); if (i + 1 < text.length) word.text += text[++i];
    } else if (c === QUOTE) {
      start();
      const close = text.indexOf(QUOTE, i + 1);
      if (close < 0) { word.odd = true; word.text += text.slice(i + 1); i = text.length; }
      else { word.text += text.slice(i + 1, close); i = close; }
    } else if (c === "\"") {
      start();
      let j = i + 1;
      for (; j < text.length && text[j] !== "\""; j += 1) {
        if (text[j] === "$" || text[j] === "`") word.odd = true;
        if (text[j] === "\\" && "$`\"\\\n".includes(text[j + 1] ?? "")) { j += 1; if (text[j] === "\n") continue; }
        word.text += text[j];
      }
      if (j >= text.length) word.odd = true;
      i = j;
    } else if ((c === "$" && text[i + 1] === "(") || c === "`") {
      // A command substitution: one unreadable word, and its inside read as commands.
      let j = i + 1;
      if (c === "`") j = text.indexOf("`", j);
      else for (let open = 0; j < text.length; j += 1) {
        if (text[j] === "(") open += 1;
        if (text[j] === ")" && --open === 0) break;
      }
      if (j < 0 || j >= text.length) j = text.length;
      start(); word.odd = true; word.text += text.slice(i, j + 1);
      if (depth < 4) out.push(...commands(text.slice(i + (c === "`" ? 1 : 2), j), depth + 1));
      i = j;
    } else if (c === "$" || c === "*" || c === "?" || c === "[") {
      start(); word.odd = true; word.text += c;
    } else if (c === "{" || c === "}") {
      start(); word.brace = true; word.text += c;
    } else if (c === "#" && !word) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i += 1;
    } else if (c === ">" || c === "<" || (c === "&" && text[i + 1] === ">")) {
      if (word && /^\d+$/.test(word.text)) word = null; else end();
      const op = /^(&>>?|<<<|<<-?|<>|[<>][&|>]?)/.exec(text.slice(i))[0];
      i += op.length - 1;
      if (op === "<<" || op === "<<-") {
        // A here-document: its delimiter is the next word, its body the lines after this one.
        const m = /^[ \t]*([^\s;&|<>()]+)/.exec(text.slice(i + 1));
        heredocs.push({ tabs: op === "<<-", delim: m ? m[1].replace(/["\\]/g, "").split(QUOTE).join("") : null });
        if (m) i += m[0].length;
      } else {
        drop = true;
      }
    } else if (c === "\n" || c === ";" || c === "&" || c === "|" || c === "(" || c === ")") {
      split();
      drop = false;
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
          if (depth < 4) out.push(...commands(body.join("\n"), depth + 1));
        }
      }
    } else if (/\s/.test(c)) {
      end();
    } else {
      start(); word.text += c;
    }
  }
  split();
  return out;
}

const isGit = (w) => /^git(\.(exe|cmd|bat|com))?$/i.test(w.text.split(/[\\/]/).pop());
const isGitPush = (w) => /^git-push(\.exe)?$/i.test(w.text.split(/[\\/]/).pop());

/** Why the push arguments are refused, or "" when they are a known, safe shape. */
function refusePush(args) {
  if (args.some((w) => w.odd)) return "unreadable";
  const positional = [];
  let del = false;
  let options = true;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i].text;
    if (options && a === "--") { options = false; continue; }
    if (options && a.startsWith("--")) {
      const [raw, value] = a.slice(2).split(/=(.*)/s);
      const negated = raw.startsWith("no-") && !(raw in PUSH_LONG);
      const name = negated ? raw.slice(3) : raw;
      const hits = name in PUSH_LONG ? [name] : Object.keys(PUSH_LONG).filter((k) => k.startsWith(name));
      if (name === "" || hits.length !== 1 || PUSH_LONG[hits[0]] < 0) return "option";
      if (hits[0] === "delete") del = !negated;
      if (PUSH_LONG[hits[0]] === 1 && value === undefined && !negated) i += 1;
      continue;
    }
    if (options && a.startsWith("-")) {
      for (let k = 1; k < a.length || k === 1; k += 1) {
        const f = a[k];
        if (f === "o") { if (k === a.length - 1) i += 1; break; }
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
    if (r === "tag" && !del) { k += 1; continue; }
    const parts = r.split(":");
    if (parts.length > 2) return "refspec";
    const dst = del ? r : parts[parts.length - 1];
    if (!/^[A-Za-z0-9._\/~^@{}+-]*$/.test(parts[0]) || !/^[A-Za-z0-9._\/+-]+$/.test(dst)) return "refspec";
    if (PROTECTED.test(dst.replace(/^(refs\/)?heads\//, "").toLowerCase())) return "protected";
  }
  return "";
}

/** Why a command is refused, or "". */
function refuse(words) {
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (/^GIT_CONFIG_(PARAMETERS|COUNT|KEY_\d+|VALUE_\d+)=/i.test(w.text)) return "config";
    if (w.odd && words[i + 1]?.text === "push") return "unreadable";
    if (isGitPush(w)) { const why = refusePush(words.slice(i + 1)); if (why) return why; continue; }
    if (!isGit(w)) continue;
    let j = i + 1;
    for (; j < words.length && words[j].text.startsWith("-"); j += 1) {
      if (words[j].odd) return "unreadable";
      const [opt, value] = words[j].text.split(/=(.*)/s);
      const arg = value ?? (GIT_OPTION_ARG.has(opt) ? words[++j] : null);
      if ((opt === "-c" || opt === "--config-env") && (!arg || arg.odd || BAD_CONFIG.test(arg.text ?? arg))) return "config";
    }
    const sub = words[j];
    if (!sub) continue;
    if (sub.odd) return "unreadable";
    if (sub.text === "push") { const why = refusePush(words.slice(j + 1)); if (why) return why; }
  }
  return "";
}

let d = "";
process.stdin.on("data", (c) => { d += c; });
process.stdin.on("end", () => {
  let command = "";
  try {
    const j = JSON.parse(d);
    command = String(j.command ?? j.tool_input?.command ?? "");
  } catch {
    process.stdout.write("allow\n");
    return;
  }
  let verdict = "deny";
  try {
    verdict = commands(command, 0).some((words) => refuse(words)) ? "deny" : "allow";
  } catch {}
  process.stdout.write(`${verdict}\n${command}`);
});
' 2>/dev/null || true)
VERDICT=${OUTPUT%%$'\n'*}
COMMAND=${OUTPUT#*$'\n'}
[ "${VERDICT}" = "${OUTPUT}" ] && COMMAND=""

[ -z "${COMMAND}" ] && [ "${VERDICT}" = "allow" ] && allow

# The one force-push that is allowed: the rebase push of an agent's own claude/ branch, leased on
# the exact commit it was last seen at. The command must be exactly
#   git push --force-with-lease=<branch>:<40-char sha> origin HEAD:<branch>
# with the same <branch> twice, starting with `claude/`. Anything else (bare --force, -f, a lease
# without a ref or a sha, a +refspec, another branch, another remote, a second command) falls
# through to the checks below and is denied. main, development and release branches cannot start
# with `claude/`, so they stay blocked. Nothing here loosens another pattern: it only skips the
# force-push ones for this exact shape.
LEASED_PUSH='^git push --force-with-lease=(claude/[A-Za-z0-9._/-]+):([0-9a-f]{40}) origin HEAD:(claude/[A-Za-z0-9._/-]+)$'
if [[ "${COMMAND}" =~ $LEASED_PUSH ]] \
  && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[3]}" ] \
  && [[ "${BASH_REMATCH[1]}" != *..* ]] \
  && [[ "${BASH_REMATCH[1]}" != */ ]]; then
  allow
fi

MESSAGE="BLOCKED: destructive git. Do not force-push, hard-reset, clean -f, or delete branches. File a signal-up triage file (docs/agents/signal-up.md) if this block is wrong."

# Every push the reader above does not accept: a force in any spelling, a protected branch, a
# shape it does not know or cannot read. No verdict at all is a deny too.
[ "${VERDICT}" = "allow" ] || deny "${MESSAGE}"

PATTERNS=(
  'git[[:space:]]+push[[:space:]]+.*--force'
  'git[[:space:]]+push[[:space:]]+-f\b'
  'push[[:space:]]+--force'
  'git[[:space:]]+reset[[:space:]]+--hard'
  'reset[[:space:]]+--hard'
  'git[[:space:]]+clean[[:space:]]+-fd'
  'git[[:space:]]+clean[[:space:]]+-f\b'
  'git[[:space:]]+branch[[:space:]]+-D\b'
  'git[[:space:]]+checkout[[:space:]]+\.'
  'git[[:space:]]+restore[[:space:]]+\.'
)

for pattern in "${PATTERNS[@]}"; do
  if printf '%s' "$COMMAND" | grep -qE "$pattern"; then
    deny "${MESSAGE}"
  fi
done

allow

#!/usr/bin/env bash
# Factory ratchet: never delete or empty hooks via shell.
# Stdin: Cursor hook JSON. Stdout: {"permission":"allow"|"deny"}.

set -u

allow() { printf '%s\n' '{"permission":"allow"}'; exit 0; }
deny() {
  printf '%s\n' "{\"permission\":\"deny\",\"user_message\":\"$1\",\"agent_message\":\"$1\"}"
  exit 2
}

INPUT=$(cat || true)
COMMAND=$(printf '%s' "$INPUT" | node -e '
let d = "";
process.stdin.on("data", (c) => { d += c; });
process.stdin.on("end", () => {
  try {
    const j = JSON.parse(d);
    process.stdout.write(String(j.command ?? j.tool_input?.command ?? ""));
  } catch {
    process.stdout.write("");
  }
});
' 2>/dev/null || true)

[ -z "${COMMAND}" ] && allow

PATTERNS=(
  'rm[[:space:]]+.*\.cursor/hooks'
  'rm[[:space:]]+-rf[[:space:]]+\.cursor/hooks'
  'rm[[:space:]]+.*\.cursor/hooks\.json'
  '>\s*\.cursor/hooks\.json'
  'truncate[[:space:]].*\.cursor/hooks'
  'mv[[:space:]]+.*\.cursor/hooks'
)

BLOCKED="BLOCKED: cannot loosen the factory ratchet via shell. File a signal-up triage file (docs/agents/signal-up.md)."

# Every place a guard lives, with either path separator and in any letter case (Windows ignores it).
# The git hooks and the config that points git at them count too (repo-boundary/02): the pre-push
# hook keeps private material out of the public repository.
HOOKS='(\.(cursor|claude)[/\\]+hooks|\.githooks|\.git[/\\]+config)'
SETTINGS='\.claude[/\\]+settings(\.[[:alnum:]_-]+)*\.json'
# One of the two folders itself (or everything in it), not another folder inside it.
FOLDER="\\.(cursor|claude)([/\\\\]+\\*?)?([\"'[:space:];&|),}]|\$)"
# A wildcard or a brace list among the things directly inside one of the folders.
GLOB="\\.(cursor|claude)[/\\\\]+[^][:space:]/\\\\;&|\"'{}()]*[*?]"
BRACE="\\.(cursor|claude)[/\\\\]+\\{[^}]*(hooks|settings)"
FILES="(${HOOKS}|${SETTINGS})"
ANY="(${HOOKS}|${SETTINGS}|${FOLDER}|${GLOB}|${BRACE})"

VERB='(^|[^[:alnum:]_.-])'

# The command with every `&`, `;` and `|` that does not end a command made `_`: one in a redirect
# (`2>&1`, `&>`), inside quotes, after a backslash, or inside `$( )` or backticks. A quote left open
# hides the rest, which can only deny more.
MASKED=$(printf '%s' "$COMMAND" | node -e '
let d = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { d += c; });
process.stdin.on("end", () => {
  const text = d.replace(/\r/g, "").replace(/\\\n/g, " ");
  const single = String.fromCharCode(39);
  const stack = [];
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const top = stack[stack.length - 1];
    let hidden = stack.length > 0;
    if (top === single) {
      if (c === single) stack.pop();
    } else if (c === "\\") {
      out += c + (text[i + 1] ?? "").replace(/[;&|]/, "_");
      i += 1;
      continue;
    } else if (c === "\"" && top === "\"") {
      stack.pop();
    } else if (c === single || c === "\"") {
      if (top !== "\"" || c === "\"") stack.push(c);
    } else if (c === "`") {
      if (top === "`") stack.pop();
      else stack.push(c);
    } else if (c === "$" && text[i + 1] === "(") {
      stack.push("(");
      out += "$(";
      i += 1;
      continue;
    } else if (c === "(" && top === "(") {
      stack.push(c);
    } else if (c === ")" && top === "(") {
      stack.pop();
    } else if (c === "&" && (/[<>]$/.test(out) || text[i + 1] === ">")) {
      hidden = true;
    }
    out += hidden && /[;&|]/.test(c) ? "_" : c;
  }
  process.stdout.write(out);
});
') || deny "$BLOCKED"

# A command that removes, moves or empties, then a guard in the same command. Bash spellings and
# PowerShell's own: PowerShell keeps quotes that its rewrite to Bash spellings drops.
REMOVE_VERBS="(rm|rmdir|unlink|shred|mv|truncate|remove-item|ri|del|erase|rd|move-item|mi|move|rename-item|ren|rni|clear-content|clc|clear-item|cli)"
PATTERNS+=("${VERB}${REMOVE_VERBS}[[:space:]][^;&|]*${ANY}")
# The old rules above, for every place a guard lives: what denies for the old place denies for each
# of them, whatever stands between the verb and the path.
PATTERNS+=(
  "rm[[:space:]]+.*${ANY}"
  "truncate[[:space:]].*${ANY}"
  "mv[[:space:]]+.*${ANY}"
  ">[[:space:]]*${ANY}"
)
# One grep for all, in any letter case. Anything but "no match" denies.
LOOSE=()
for pattern in "${PATTERNS[@]}"; do
  LOOSE+=(-e "$pattern")
done
printf '%s' "$MASKED" | grep -qiE "${LOOSE[@]}"
case $? in
  1) ;;
  *) deny "$BLOCKED" ;;
esac
# Whatever may stand between a verb and a path: other arguments, quotes, a parent folder.
BEFORE="([^;&|]*[][:space:]\"'/\\\\=:,({])?"
# The rest of one command: a separator inside quotes does not end it.
SAME="([^;&|\"']|'[^']*'|\"[^\"]*\")*"
# The start of a path: plain, or inside quotes where it may hold spaces.
START="([\"'][^\"']*|[^[:space:];&|\"']*)"
# A parameter after the last path whose value is not another path: PowerShell's common ones and
# Copy-Item's own, down to the shortest prefix PowerShell accepts.
PARAMETER='(ea|wa|infa|proga|ev|wv|iv|ov|ob|pv|(error|warning|information)[av][[:alpha:]]*|pro[[:alpha:]]*|out[vb][[:alpha:]]*|pi[[:alpha:]]*|fi[[:alpha:]]*|fr[[:alpha:]]*|to[[:alpha:]]*|inc[[:alpha:]]*|ex[[:alpha:]]*|cr[[:alpha:]]*)'
WORD="(\"[^\"]*\"|'[^']*'|[^[:space:];&|<>\"',-][^[:space:];&|<>\"',]*)"
VALUE="${WORD}([[:space:]]*,[[:space:]]*${WORD})*"
# What may follow a path that is the last argument: parameters, switches, redirects, a comment.
TAIL="[[:space:]]+-${PARAMETER}([[:space:]]+|:[[:space:]]*)${VALUE}"
TAIL+="|[[:space:]]+--(preserve|no-preserve|backup|reflink|sparse|update|context|suffix)=[^[:space:];&|<>]*"
TAIL+="|[[:space:]]+--|[[:space:]]+--?[[:alnum:]:\$][[:alnum:]:\$-]*"
TAIL+="|[[:space:]]*(\\*|[0-9]*)>>?&?[[:space:]]*[^[:space:];&|<>]+|[[:space:]]*<[[:space:]]*[^[:space:];&|<>]+"
LAST="[\"']?(${TAIL})*[[:space:]]*(\$|[;&|)}]|[[:space:]]#)"
# A command that removes or empties, and a variable it is given: the body of a loop.
EACH_REMOVES="[{;][[:space:]]*(do[[:space:]]+)?(rm|mv|truncate|tee)[[:space:]][^;&|}]*[\$]"
REMOVERS="(rm|mv|truncate|shred|unlink)"
INSIDE_CD="${VERB}(cd|pushd)[[:space:]]+[\"']?[^;&|\"' ]*"
AFTER_CD="[/\\\\]*[\"']?[[:space:]]*(;|&&).*"
# The other ways to write a file, for use after such a `cd`. A flag is a word of its own: `-i` is
# not part of a file name, and `-Method` names no output file.
FETCH="(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)(\\.exe)?[[:space:]](${SAME}[[:space:]])?(-[[:alpha:]]*o|--output(-document)?|-outf[[:alpha:]]*)[[:space:]:=]+"
SED="sed[[:space:]](${SAME}[[:space:]])?(-[[:alpha:]]*i|--in-place)"
DEST="-dest[[:alpha:]]*[[:space:]:]+"
INTO="(-[[:alpha:]]{0,3}t[[:space:]]+|--target-directory(=|[[:space:]]+))"
# In a guard folder every relative name is a guard. A path from a root, a home, a variable or a
# drive letter is not relative.
RELATIVE="[\"']?([^-/~\$[:space:]\"'[:alpha:]]|[[:alpha:]]([^:]|\$))"
# `git checkout` writes there when it is given paths; a branch name alone is a switch.
HOOKS_GIT="git[[:space:]]+(restore[[:space:]]|checkout[[:space:]]([^;&|]*[[:space:]])?(--[[:space:]]+${RELATIVE}|\\.([[:space:];&|)]|\$)|[\"']?[^-[:space:];&|\"'][^[:space:];&|\"']*\\.(mjs|cjs|js|sh|json)([\"'[:space:];&|)]|\$)))"
IN_HOOKS="(${SED}|ln[[:space:]]|${HOOKS_GIT}|dd[[:space:]]${SAME}of=${RELATIVE}|${FETCH}${RELATIVE}|cp[[:space:]]([^;&|]*[[:space:]])?(${DEST}|${INTO})${RELATIVE})"
# One level up, only the hooks folder and the settings files are.
NAME="[\"']?(\\.[/\\\\]+)*(hooks|settings|\\*)"
WHOLE_NAME="[\"']?(\\.[/\\\\]+)*(hooks(\\.json)?|settings(\\.[[:alnum:]_-]+)*\\.json|\\*)([/\\\\\"';&|)[:space:]]|\$)"
HERE="[\"']?\\.[/\\\\]*[\"']?"
IN_FOLDER="(${SED}${SAME}[[:space:]]${NAME}"
IN_FOLDER+="|dd[[:space:]]${SAME}of=${NAME}"
IN_FOLDER+="|${FETCH}${NAME}"
IN_FOLDER+="|git[[:space:]]+(checkout|restore)[[:space:]]([^;&|]*[[:space:]])?(${WHOLE_NAME}|\\.([[:space:];&|)]|\$))"
IN_FOLDER+="|(cp|ln)[[:space:]][^;&|]*${DEST}${NAME}"
IN_FOLDER+="|(cp|ln)[[:space:]]([^;&|]*[[:space:]])?${INTO}${HERE}[[:space:]][^;&|]*(hooks|settings)"
IN_FOLDER+="|(cp|ln)[[:space:]][^;&|]*(hooks|settings)[^;&|]*[[:space:]]${HERE}${LAST}"
IN_FOLDER+="|ln[[:space:]][^;&|]*[[:space:]]${NAME}[^[:space:];&|\"']*${LAST})"

GUARD_PATTERNS=(
  # remove, move, empty
  "${VERB}(rm|rmdir|unlink|shred|mv|truncate)[[:space:]]${BEFORE}${ANY}"
  "${ANY}[^;&]*\\|&?[[:space:]]*(rm|mv|truncate)([[:space:]]|\$)"
  "${VERB}find[[:space:]][^;&|]*\\.(cursor|claude)[^;&|]*-delete"
  "${VERB}find[[:space:]][^;&|]*${ANY}[^;&|]*-(exec|execdir|ok)[[:space:]]+${REMOVERS}([[:space:]]|\$)"
  "${ANY}[^;&]*\\|&?[[:space:]]*xargs[[:space:]]([^;&|]*[[:space:]])?${REMOVERS}([[:space:]]|\$)"
  "${ANY}[^;&]*\\|&?[[:space:]]*(%|foreach-object|foreach)[^|;{]*\\{([^}]*[;[:space:]])?[[:space:]]*(rm|mv|truncate|tee)[[:space:]]"
  "${ANY}[^;&]*\\|&?[[:space:]]*while[[:space:]][^&]*${EACH_REMOVES}"
  "${VERB}(for|foreach)[[:space:](][^{;]*${ANY}[^&]*${EACH_REMOVES}"
  # overwrite
  ">>?\\|?[[:space:]]*[\"']?[^[:space:];&|<>\"']*${FILES}"
  "(^|[^-=<])>>?\\|?[[:space:]]*(\"[^\"]*${FILES}[^\"]*\"|'[^']*${FILES}[^']*')"
  "${VERB}tee[[:space:]]${BEFORE}${FILES}"
  "${VERB}(cp|ln)[[:space:]][^;&|]*[[:space:]][\"']?[^[:space:];&|\"']*(${HOOKS}[^[:space:];&|\"']*|${SETTINGS}|\\.(cursor|claude)[/\\\\]*)${LAST}"
  "${VERB}(cp|ln)[[:space:]][^;&|]*[[:space:]](\"[^\"]*${FILES}[^\"]*|'[^']*${FILES}[^']*)${LAST}"
  "${VERB}cp[[:space:]][^;&|]*-dest[[:alpha:]]*[[:space:]:]+[\"']?[^[:space:];&|\"']*${ANY}"
  "${VERB}(cp|ln)[[:space:]]([^;&|]*[[:space:]])?(-[[:alpha:]]{0,3}t[[:space:]]+|--target-directory(=|[[:space:]]+))[\"']?[^[:space:];&|\"']*${ANY}"
  "${VERB}(tee|new-item|ni)[[:space:]][^;&|]*\\.(cursor|claude)[/\\\\]*[\"']?[[:space:]]([^;&|]*[[:space:]])?-name[[:space:]:]+[\"']?(settings|hooks)"
  "${VERB}(tee|new-item|ni)[[:space:]][^;&|]*-name[[:space:]:]+[\"']?(settings|hooks)[^;&|]*\\.(cursor|claude)[/\\\\]*[\"']?([[:space:]]|\$)"
  "${VERB}(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)(\\.exe)?([[:space:]]${SAME})?[[:space:]](-[[:alpha:]]*o|--output(-document)?|-outf[[:alpha:]]*)[[:space:]:=]*${START}${FILES}"
  "${VERB}sed[[:space:]]${SAME}-i${SAME}${START}${FILES}"
  "${VERB}dd[[:space:]]${SAME}of=${START}${FILES}"
  "git[[:space:]]+(checkout|restore)[[:space:]][^;&|]*${ANY}"
  # git skips a hook that is not a program
  "${VERB}chmod[[:space:]][^;&|]*\\.githooks"
  "${INSIDE_CD}\\.githooks${AFTER_CD}${VERB}chmod[[:space:]]"
  # the same from inside a guard folder
  "${INSIDE_CD}${HOOKS}${AFTER_CD}(${VERB}(rm|mv|truncate|tee)[[:space:]]|(^|[^0-9&=<-])>>?\\|?[[:space:]]*[\"']?([^/~&|[:space:]\"'\$>[:alpha:]]|[[:alpha:]]([^:]|\$))|${VERB}cp[[:space:]][^;&|]*[[:space:]][\"']?[^-/~\$[:space:]\"';&|:>][^[:space:];&|\"':>]*${LAST}|${VERB}${IN_HOOKS})"
  "${INSIDE_CD}\\.(cursor|claude)${AFTER_CD}((${VERB}(rm|mv|truncate|tee)[[:space:]][^;&|]*|>\\|?[[:space:]]*[\"']?(\\.[/\\\\]+)*)(hooks|settings|\\*)|${VERB}cp[[:space:]][^;&|]*[[:space:]][\"']?(\\.[/\\\\]+)*(hooks|settings)[^[:space:];&|\"']*${LAST}|${VERB}${IN_FOLDER})"
)

# The patterns read one line: continued lines are joined, any other line break separates two
# commands, and `||` is a separator rather than a pipe. Node joins them: bash's own substitution
# takes minutes on a long Markdown table. Two lines are read: the command as written, and the same
# with the `&`, `;` and `|` that do not end a command hidden (MASKED). Either one can deny.
LINE=$(printf '%s\0%s' "$COMMAND" "$MASKED" | node -e '
let d = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { d += c; });
process.stdin.on("end", () => {
  const join = (text) =>
    text.replace(/\r/g, "")
      .replace(/\\\n/g, " ")
      .replace(/\|(&?)[ \t]*\n/g, "|$1 ")
      .replace(/\n/g, " ; ")
      .replace(/\|\|/g, " ; ");
  const [written, masked] = d.split("\0");
  if (masked === undefined) process.exit(1);
  process.stdout.write(`${join(written)}\n${join(masked)}`);
});
') || deny "$BLOCKED"

# All of them in one grep: a process is slow to start on Windows. Anything but "no match" denies,
# so a pattern grep cannot read does not switch the rest off.
MATCH=()
for pattern in "${GUARD_PATTERNS[@]}"; do
  MATCH+=(-e "$pattern")
done
printf '%s' "$LINE" | grep -qiE "${MATCH[@]}"
case $? in
  1) allow ;;
  *) deny "$BLOCKED" ;;
esac

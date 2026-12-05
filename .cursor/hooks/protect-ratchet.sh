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

for pattern in "${PATTERNS[@]}"; do
  if printf '%s' "$COMMAND" | grep -qE "$pattern"; then
    deny "$BLOCKED"
  fi
done

# Every place a guard lives, with either path separator and in any letter case (Windows ignores it).
HOOKS='\.(cursor|claude)[/\\]+hooks'
SETTINGS='\.claude[/\\]+settings(\.[[:alnum:]_-]+)*\.json'
# One of the two folders itself (or everything in it), not another folder inside it.
FOLDER="\\.(cursor|claude)([/\\\\]+\\*?)?([\"'[:space:];&|),}]|\$)"
# A wildcard or a brace list among the things directly inside one of the folders.
GLOB="\\.(cursor|claude)[/\\\\]+[^][:space:]/\\\\;&|\"'{}()]*[*?]"
BRACE="\\.(cursor|claude)[/\\\\]+\\{[^}]*(hooks|settings)"
FILES="(${HOOKS}|${SETTINGS})"
ANY="(${HOOKS}|${SETTINGS}|${FOLDER}|${GLOB}|${BRACE})"

VERB='(^|[^[:alnum:]_.-])'
# Whatever may stand between a verb and a path: other arguments, quotes, a parent folder.
BEFORE="([^;&|]*[][:space:]\"'/\\\\=:,({])?"
# The rest of one command: a separator inside quotes does not end it.
SAME="([^;&|\"']|'[^']*'|\"[^\"]*\")*"
# The start of a path: plain, or inside quotes where it may hold spaces.
START="([\"'][^\"']*|[^[:space:];&|\"']*)"
# A parameter after the last path whose value is not another path: PowerShell's common ones and
# Copy-Item's filters.
PARAMETER='(ea|wa|infa|proga|ev|wv|iv|ov|ob|pv|(error|warning|information|progress)[av][[:alpha:]]*|out[vb][[:alpha:]]*|pipe[[:alpha:]]*|fil[[:alpha:]]*|inc[[:alpha:]]*|exc[[:alpha:]]*|cr[[:alpha:]]*)'
VALUE="(\"[^\"]*\"|'[^']*'|[^[:space:];&|<>\"'-][^[:space:];&|<>\"']*)"
# What may follow a path that is the last argument: parameters, switches, redirects, a comment.
TAIL="[[:space:]]+-${PARAMETER}([[:space:]]+|:)${VALUE}|[[:space:]]+--?[[:alnum:]:\$][[:alnum:]:\$-]*|[[:space:]]*[0-9]*>>?&?[[:space:]]*[^[:space:];&|<>]+"
LAST="[\"']?(${TAIL})*[[:space:]]*(\$|[;&|)}]|[[:space:]]#)"
# A command that removes or empties, and a variable it is given: the body of a loop.
EACH_REMOVES="[{;][[:space:]]*(do[[:space:]]+)?(rm|mv|truncate|tee)[[:space:]][^;&|}]*[\$]"
REMOVERS="(rm|mv|truncate|shred|unlink)"
INSIDE_CD="${VERB}cd[[:space:]]+[\"']?[^;&|\"' ]*"
AFTER_CD="[/\\\\]*[\"']?[[:space:]]*(;|&&).*"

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
  # the same from inside a guard folder
  "${INSIDE_CD}${HOOKS}${AFTER_CD}(${VERB}(rm|mv|truncate|tee)[[:space:]]|(^|[^0-9&=<-])>>?[[:space:]]*[\"']?[^/~&[:space:]\"'\$>]|${VERB}cp[[:space:]][^;&|]*[[:space:]][\"']?[^-/~\$[:space:]\"';&|:>][^[:space:];&|\"':>]*${LAST})"
  "${INSIDE_CD}\\.(cursor|claude)${AFTER_CD}((${VERB}(rm|mv|truncate|tee)[[:space:]][^;&|]*|>[[:space:]]*[\"']?(\\.[/\\\\]+)*)(hooks|settings|\\*)|${VERB}cp[[:space:]][^;&|]*[[:space:]][\"']?(\\.[/\\\\]+)*(hooks|settings)[^[:space:];&|\"']*${LAST})"
)

# The patterns read one line: continued lines are joined, any other line break separates two
# commands, and `||` is a separator rather than a pipe. Node joins them: bash's own substitution
# takes minutes on a long Markdown table.
LINE=$(printf '%s' "$COMMAND" | node -e '
let d = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { d += c; });
process.stdin.on("end", () => {
  process.stdout.write(
    d.replace(/\r/g, "")
      .replace(/\\\n/g, " ")
      .replace(/\|[ \t]*\n/g, "| ")
      .replace(/\n/g, " ; ")
      .replace(/\|\|/g, " ; "),
  );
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

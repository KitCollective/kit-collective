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
FOLDER="\\.(cursor|claude)([/\\\\]+\\*?)?([\"'[:space:];&|)}]|\$)"
FILES="(${HOOKS}|${SETTINGS})"
ANY="(${HOOKS}|${SETTINGS}|${FOLDER})"

VERB='(^|[^[:alnum:]_.-])'
# Whatever may stand between a verb and a path: other arguments, quotes, a parent folder.
BEFORE="([^;&|]*[][:space:]\"'/\\\\=:,(])?"
# A path as the last word of a command, with at most switches after it.
LAST="[\"']?([[:space:]]+-[[:alnum:]:\$]+)*[[:space:]]*(\$|[;&|)}])"

GUARD_PATTERNS=(
  # remove, move, empty
  "${VERB}(rm|rmdir|unlink|shred|mv|truncate)[[:space:]]${BEFORE}${ANY}"
  "${ANY}[^;&]*\\|[[:space:]]*(rm|mv|truncate)([[:space:]]|\$)"
  "${VERB}find[[:space:]][^;&|]*\\.(cursor|claude)[^;&|]*-delete"
  # overwrite
  ">>?\\|?[[:space:]]*[\"']?[^[:space:];&|<>\"']*${FILES}"
  "${VERB}tee[[:space:]]${BEFORE}${FILES}"
  "${VERB}cp[[:space:]][^;&|]*[[:space:]][\"']?[^[:space:];&|\"']*(${HOOKS}[^[:space:];&|\"']*|${SETTINGS}|\\.(cursor|claude)[/\\\\]*)${LAST}"
  "${VERB}cp[[:space:]][^;&|]*-dest[[:alpha:]]*[[:space:]:]+[\"']?[^[:space:];&|\"']*${ANY}"
  "${VERB}sed[[:space:]][^;&|]*-i.*${FILES}"
  "${VERB}dd[[:space:]].*of=[\"']?[^[:space:]]*${FILES}"
  "git[[:space:]]+(checkout|restore)[[:space:]][^;&|]*${FILES}"
  # the same from inside a guard folder
  "${VERB}cd[[:space:]]+[\"']?[^;&|\"' ]*${HOOKS}[/\\\\]*[\"']?[[:space:]]*(;|&&).*${VERB}(rm|mv|truncate|tee)[[:space:]]"
  "${VERB}cd[[:space:]]+[\"']?[^;&|\"' ]*\\.(cursor|claude)[/\\\\]*[\"']?[[:space:]]*(;|&&).*(${VERB}(rm|mv|truncate|tee)[[:space:]][^;&|]*|>[[:space:]]*[\"']?)(hooks|settings|\\*)"
)

for pattern in "${GUARD_PATTERNS[@]}"; do
  if printf '%s' "$COMMAND" | grep -qiE -- "$pattern"; then
    deny "$BLOCKED"
  fi
done

allow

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

# The one force-push that is allowed: the rebase push of an agent's own claude/ branch, leased on
# the exact commit it was last seen at. The command must be exactly
#   git push --force-with-lease=<branch>:<40-char sha> origin HEAD:<branch>
# with the same <branch> twice, starting with `claude/`. Anything else (bare --force, -f, a lease
# without a ref or a sha, a +refspec, another branch, another remote, a second command) falls
# through to the patterns below and is denied. main, development and release branches cannot start
# with `claude/`, so they stay blocked. Nothing here loosens another pattern: it only skips the
# force-push ones for this exact shape.
LEASED_PUSH='^git push --force-with-lease=(claude/[A-Za-z0-9._/-]+):([0-9a-f]{40}) origin HEAD:(claude/[A-Za-z0-9._/-]+)$'
if [[ "${COMMAND}" =~ $LEASED_PUSH ]] \
  && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[3]}" ] \
  && [[ "${BASH_REMATCH[1]}" != *..* ]] \
  && [[ "${BASH_REMATCH[1]}" != */ ]]; then
  allow
fi

# A push, wherever `push` stands after `git` (`git -C . push`, `git -c k=v push`, `git.exe push`),
# within one command: `[^;&|]*` does not cross a separator. What follows is read inside it.
PUSH='git(\.exe)?[[:space:]]+([^;&|]*[[:space:]])?push([[:space:]]|$)'
# An argument of that push, after any others.
ARG="${PUSH}([^;&|]*[[:space:]])?"

PATTERNS=(
  'git[[:space:]]+push[[:space:]]+.*--force'
  'git[[:space:]]+push[[:space:]]+-f\b'
  'push[[:space:]]+--force'
  # The force flags in any place after `push`: --force, --force-with-lease, --force-if-includes,
  # -f and bundled short flags (-fu), and a +refspec (also quoted), which forces without a flag.
  "${PUSH}[^;&|]*--force"
  "${ARG}-[a-zA-Z]*f[a-zA-Z]*([[:space:]]|\$)"
  "${ARG}[\"']?\\+[^[:space:]]"
  # Whatever the flags, a push to main, master, development, staging, production or a release/
  # branch, and a mirror push. The branch must stand alone or after a colon or refs/heads/, so
  # claude/release-notes is not one.
  "${ARG}[^[:space:]]*(:|refs/heads/)(main|master|development|staging|production|release/[^[:space:]\"']*)([[:space:]\"']|\$)"
  "${ARG}[\"']?(main|master|development|staging|production|release/[^[:space:]\"']*)([[:space:]\"']|\$)"
  "${PUSH}[^;&|]*--mirror"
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
    deny "BLOCKED: destructive git. Do not force-push, hard-reset, clean -f, or delete branches. File a signal-up triage file (docs/agents/signal-up.md) if this block is wrong."
  fi
done

allow

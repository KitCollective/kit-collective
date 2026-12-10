#!/usr/bin/env bash
# Factory ratchet (KIT-23): deny git push when the pushed branch is behind origin/development, or
# when the pre-push hook is not in place (repo-boundary/02). The hook is
# block-push-behind-development.mjs. The ratchet runner loads it in its own process; this runs it as
# a command, with the current directory as the base when the input names none.
# Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
INPUT=$(cat || true)
OUTPUT=$(printf '%s' "$INPUT" | node "$here/lib/run-hook.mjs" block-push-behind-development)
STATUS=$?
if [ "$STATUS" -eq 0 ] || [ "$STATUS" -eq 2 ]; then
  printf '%s\n' "$OUTPUT"
  exit "$STATUS"
fi
# The hook did not run (no node, a crash): a command that mentions a push is not let through.
case "$INPUT" in
  *push*)
    msg="BLOCKED: this command mentions a push and the push check could not read it."
    printf '%s\n' "{\"permission\":\"deny\",\"user_message\":\"$msg\",\"agent_message\":\"$msg\"}"
    exit 2
    ;;
esac
printf '%s\n' '{"permission":"allow"}'

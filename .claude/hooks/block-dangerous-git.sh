#!/usr/bin/env bash
# Factory ratchet: deny destructive git commands. The hook is block-dangerous-git.mjs. The ratchet
# runner loads it in its own process; this runs it as a command. Stdin: hook JSON.
# Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-dangerous-git

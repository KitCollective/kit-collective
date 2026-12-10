#!/usr/bin/env bash
# Factory ratchet: deny git add/commit that introduces Danish *identifier* names. The hook is
# block-danish-code-identifiers.mjs. The ratchet runner loads it in its own process; this runs it
# as a command, in the current directory's repository. Stdin: hook JSON.
# Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-danish-code-identifiers

#!/usr/bin/env bash
# Factory ratchet (KIT-23): deny git push when the pushed branch is behind origin/development. The
# hook is block-push-behind-development.mjs. The ratchet runner loads it in its own process; this
# runs it as a command, with the current directory as the base when the input names none.
# Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-push-behind-development

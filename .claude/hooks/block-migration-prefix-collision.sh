#!/usr/bin/env bash
# Factory ratchet (KIT-125): deny git add/commit of packages/db/migrations/NNNN_*.sql when
# origin/development already has a different file with that prefix. The hook is
# block-migration-prefix-collision.mjs. The ratchet runner loads it in its own process; this runs
# it as a command, in the current directory's repository. Stdin: hook JSON.
# Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-migration-prefix-collision

#!/usr/bin/env bash
# Factory ratchet (KIT-34): deny git commits that hand-type dev-Postgres squad/club proof counts.
# The hook is block-hand-typed-seed-db-counts.mjs. The ratchet runner loads it in its own process;
# this runs it as a command. Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-hand-typed-seed-db-counts

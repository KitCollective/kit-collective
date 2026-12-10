#!/usr/bin/env bash
# Factory ratchet (KIT-16): deny development-lane seed runs against substitute Postgres. The hook
# is block-seed-substitute-db.mjs. The ratchet runner loads it in its own process; this runs it as
# a command. Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-seed-substitute-db

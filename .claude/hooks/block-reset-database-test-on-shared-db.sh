#!/usr/bin/env bash
# Factory ratchet (KIT-73, tightened KIT-211): deny test runs that would DROP / resetDatabase while
# DATABASE_URL points at the shared development Postgres. The hook is
# block-reset-database-test-on-shared-db.mjs. The ratchet runner loads it in its own process; this
# runs it as a command. Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-reset-database-test-on-shared-db

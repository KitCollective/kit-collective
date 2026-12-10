#!/usr/bin/env bash
# Factory ratchet (KIT-34 round 6): deny @kit/seed-apify test runs against the shared development
# DATABASE_URL. The hook is block-seed-apify-test-on-shared-db.mjs. The ratchet runner loads it in
# its own process; this runs it as a command. Stdin: hook JSON.
# Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-seed-apify-test-on-shared-db

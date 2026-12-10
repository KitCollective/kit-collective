#!/usr/bin/env bash
# Factory ratchet (KIT-34): deny forging seed development proof output files. The hook is
# block-manual-seed-development-proof.mjs. The ratchet runner loads it in its own process; this
# runs it as a command. Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-manual-seed-development-proof

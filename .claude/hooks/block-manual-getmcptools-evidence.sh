#!/usr/bin/env bash
# Factory ratchet (KIT-17): deny forging GetMcpTools catalog evidence files. The hook is
# block-manual-getmcptools-evidence.mjs. The ratchet runner loads it in its own process; this runs
# it as a command. Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/run-hook.mjs" block-manual-getmcptools-evidence

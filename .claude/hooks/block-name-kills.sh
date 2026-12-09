#!/usr/bin/env bash
# Factory ratchet (harness-v2/48): a command that names a stop word (kill, pkill, taskkill,
# Stop-Process, ...) may hold only a stop by an id written out and text commands; the rest is
# denied. The allowed forms, and what it does not see, are in lib/name-kills.mjs.
# Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/name-kills.mjs"

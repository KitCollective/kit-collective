#!/usr/bin/env bash
# Factory ratchet (harness-v2/48): deny stopping processes by name (taskkill /IM, Stop-Process
# -Name, pkill, killall, ...). Stop only processes you started, by their id. The reading of the
# command, and what it does not catch, are in lib/name-kills.mjs.
# Stdin: hook JSON. Stdout: {"permission":"allow"|"deny"}. Exit 2 = deny.
here=${0%[/\\]*}
[ "$here" = "$0" ] && here=.
exec node "$here/lib/name-kills.mjs"

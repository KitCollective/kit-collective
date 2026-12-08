#!/usr/bin/env bash
# Stamps a device run's output folder with the commit it was made from and publishes it as app
# evidence (harness-v2/43). Called by run-evidence.sh; runnable alone.
#
#   publish-run.sh <out-folder> <ticket> <pr-number> <sha>
#
# The private issue is not named here: scripts/publish-evidence.mjs reads it (E2E_PRIVATE_REPO and
# E2E_PRIVATE_ISSUE, or EVIDENCE_PRIVATE_*, from the shell, then from the env file named by
# E2E_ENV_FILE or the main checkout's .env). See docs/agents/device-flows.md, Settings.
set -euo pipefail

out="$1"
ticket="$2"
pr_number="$3"
sha="$4"
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"

# Each file must say which head it was made from; the publish command refuses any other.
node "$root/scripts/publish-evidence.mjs" --stamp "$out"
node "$root/scripts/publish-evidence.mjs" \
  --ticket "$ticket" --pr "$pr_number" --head "$sha" --surface app --from "$out"

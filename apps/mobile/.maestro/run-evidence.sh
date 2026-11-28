#!/usr/bin/env bash
# Runs the device flow for the current commit on this Mac and publishes the
# evidence (KIT-267, ADR-0048, ADR-0049): screenshots and recordings to the
# evidence bucket and the `Device flows` commit status on every run, and for a
# PR also the review, the PR comment and the Linear workpad links.
#
# What runs: the issue's own flow, `slices/<KEY>.yaml`; with `E2E_FLOWS=regression`
# the nine regression flows instead.
#
# Agents run `device-run.sh`, which queues, starts the API, installs the app and
# calls this script. By hand:
#   apps/mobile/.maestro/local-api.sh     (terminal 1)
#   apps/mobile/.maestro/build-local.sh   (cached native binary, fresh JavaScript)
#   apps/mobile/.maestro/run-evidence.sh  (terminal 2)
#
# Settings (R2 account keys, E2E_R2_BUCKET, E2E_EVIDENCE_BASE_URL,
# E2E_LINEAR_API_KEY) are read from the main checkout's .env, or from E2E_ENV_FILE.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
# The main checkout holds .env; a worktree gets no copy. The path is asked for as
# absolute: in a main checkout git otherwise answers relative to $here, not to the caller.
env_file="${E2E_ENV_FILE:-$(cd "$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)/.env}"
lane="$(node -p "require(process.argv[1]).lanes.integration" "$root/factory.config.json")"
repository="$(node -p "require(process.argv[1]).github.ownerRepo" "$root/factory.config.json")"
sha="$(git -C "$root" rev-parse HEAD)"

# shellcheck source=source-stamp.sh
source "$here/source-stamp.sh"
# shellcheck source=simulator.sh
source "$here/simulator.sh"
# shellcheck source=slice-flow.sh
source "$here/slice-flow.sh"
refuse_uncommitted "${app_sources[@]}" "${api_sources[@]}"
refuse_uncommitted_flows
if [[ "$(cat "$stamp_dir/app-$E2E_SIMULATOR_UDID" 2>/dev/null)" != "$(source_stamp "${app_sources[@]}")" ]]; then
  echo "The app on the simulator was not built from $sha: run build-local.sh first." >&2
  exit 2
fi
if [[ "$(cat "$stamp_dir/api" 2>/dev/null)" != "$(source_stamp "${api_sources[@]}")" ]]; then
  echo "The local API was not started from $sha: restart local-api.sh first." >&2
  exit 2
fi

# The flow to run must exist before any status is set.
if [[ "${E2E_FLOWS:-slice}" != regression ]]; then
  slice_flow_path >/dev/null || exit 2
fi

status() {
  gh api "repos/$repository/statuses/$sha" -f context="Device flows" -f state="$1" -f description="$2" >/dev/null
}

rm -rf "$here/out"
status pending "Running on the iOS Simulator"
# A run that stops before its verdict must not leave the status pending.
verdict_written=no
trap '[[ $verdict_written == yes ]] || status error "Evidence run stopped before a verdict"' EXIT
flows_status=success
"$here/run-local.sh" || flows_status=failure

node --env-file="$env_file" "$root/scripts/e2e/upload-run.mjs" "$sha" "$here/out"

export E2E_SHA="$sha" E2E_FLOWS_STATUS="$flows_status" E2E_REPOSITORY="$repository"
# The integration lane is decided first: an open promotion PR has that lane as
# its head, and its runs are the "before" for later PRs, not PR runs.
branch="$(git -C "$root" branch --show-current)"
if [[ "$branch" == "$lane" ]] || git -C "$root" merge-base --is-ancestor "$sha" "origin/$lane"; then
  export E2E_RUN_ORIGIN=integration
else
  # `gh pr view --repo` needs the branch named; without it gh finds no PR.
  pr_number="$(gh pr view "$branch" --repo "$repository" --json number --jq .number 2>/dev/null || true)"
  if [[ -z "$pr_number" ]]; then
    echo "No PR for $branch and $sha is not on origin/$lane: nothing to compare or record." >&2
    exit 2
  fi
  export E2E_RUN_ORIGIN=pr E2E_PR_NUMBER="$pr_number"
  E2E_PR_TITLE="$(gh pr view "$pr_number" --repo "$repository" --json title --jq .title)"
  E2E_GITHUB_TOKEN="$(gh auth token)"
  export E2E_PR_TITLE E2E_GITHUB_TOKEN
fi
# A run of picked flows is no "before" for later PRs: they would compare against missing screens.
if [[ -n "${E2E_FLOW_LIST:-}" && "$E2E_RUN_ORIGIN" == integration ]]; then
  echo "Only some flows ran: not recorded as a baseline."
else
  node --env-file="$env_file" "$root/scripts/e2e/review-run.mjs"
fi

if [[ "$flows_status" == success ]]; then
  passed="All flows passed"
  [[ -z "${E2E_FLOW_LIST:-}" ]] || passed="Selected flows passed: $E2E_FLOW_LIST"
  # GitHub refuses a status description over 140 characters.
  status success "${passed:0:140}"
  verdict_written=yes
else
  status failure "A flow failed"
  verdict_written=yes
  exit 1
fi

#!/usr/bin/env bash
# Runs the device flow for the current commit on this Mac and publishes the
# evidence (KIT-267, ADR-0048, ADR-0049, harness-v2/43): the `Device flows` commit status on
# every run, and for a PR its screenshots and recordings, compressed, on the ticket's private
# issue (App evidence is private until the test photos are cleared), with a pointer on the PR.
# Nothing is written to a storage bucket.
#
# What runs: the issue's own flow, `slices/<KEY>.yaml`; with `E2E_FLOWS=regression`
# the ten regression flows instead.
#
# Agents run `device-run.sh`, which queues, starts the API, installs the app and
# calls this script. By hand:
#   apps/mobile/.maestro/local-api.sh     (terminal 1)
#   apps/mobile/.maestro/build-local.sh   (cached native binary, fresh JavaScript)
#   apps/mobile/.maestro/run-evidence.sh  (terminal 2)
#
# Publishing needs gh 2.99.0 or newer signed in, ffmpeg, and the private issue:
# E2E_PRIVATE_REPO=owner/name and E2E_PRIVATE_ISSUE=<number> (set in the shell, or in the main
# checkout's .env or E2E_ENV_FILE). E2E_TICKET names the ticket when the PR title does not
# start with it.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
# The main checkout holds .env; a worktree gets no copy. The path is asked for as
# absolute: in a main checkout git otherwise answers relative to $here, not to the caller.
env_file="${E2E_ENV_FILE:-$(cd "$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)/.env}"
env_args=()
[[ ! -f "$env_file" ]] || env_args=(--env-file="$env_file")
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

# The integration lane is decided first: an open promotion PR has that lane as its head, and
# its runs are not PR evidence.
branch="$(git -C "$root" branch --show-current)"
if [[ "$branch" == "$lane" ]] || git -C "$root" merge-base --is-ancestor "$sha" "origin/$lane"; then
  echo "$sha is on origin/$lane: evidence belongs to a pull request, nothing to publish."
else
  # `gh pr view --repo` needs the branch named; without it gh finds no PR.
  pr_number="$(gh pr view "$branch" --repo "$repository" --json number --jq .number 2>/dev/null || true)"
  if [[ -z "$pr_number" ]]; then
    echo "No PR for $branch and $sha is not on origin/$lane: nothing to publish." >&2
    exit 2
  fi
  ticket="${E2E_TICKET:-}"
  if [[ -z "$ticket" ]]; then
    pr_title="$(gh pr view "$pr_number" --repo "$repository" --json title --jq .title)"
    [[ "$pr_title" =~ ^([A-Za-z0-9._-]+/[0-9]+|[A-Z][A-Z0-9]*-[0-9]+) ]] && ticket="${BASH_REMATCH[1]}"
  fi
  if [[ -z "$ticket" ]]; then
    echo "The PR title does not start with the ticket (<effort>/NN): set E2E_TICKET." >&2
    exit 2
  fi
  # Each file must say which head it was made from; the publish command refuses any other.
  node "$root/scripts/publish-evidence.mjs" --stamp "$here/out"
  # macOS bash 3.2 fails on an empty array under `set -u`, so the array is expanded with `+`.
  node ${env_args[@]+"${env_args[@]}"} "$root/scripts/publish-evidence.mjs" \
    --ticket "$ticket" --pr "$pr_number" --head "$sha" --surface app \
    --private-repo "${E2E_PRIVATE_REPO:-${EVIDENCE_PRIVATE_REPO:-}}" \
    --private-issue "${E2E_PRIVATE_ISSUE:-${EVIDENCE_PRIVATE_ISSUE:-}}" \
    --from "$here/out"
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

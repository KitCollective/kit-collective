#!/usr/bin/env bash
# Runs the device flows on a local iOS Simulator (KIT-267).
#   1. .maestro/local-api.sh              (terminal 1: local API on a disposable database)
#   2. .maestro/build-local.sh            (Release build on the flows' own simulator)
#   3. .maestro/run-local.sh [flow.yaml]  (terminal 2; no argument = this issue's slice flow,
#      E2E_FLOWS=regression = the ten regression flows, or only those named in E2E_FLOW_LIST)
# Screenshots and recordings land in .maestro/out/.
set -euo pipefail

cd "$(dirname "$0")"
# shellcheck source=local.env.sh
source ./local.env.sh
# shellcheck source=simulator.sh
source ./simulator.sh
# shellcheck source=source-stamp.sh
source ./source-stamp.sh
# shellcheck source=slice-flow.sh
source ./slice-flow.sh

# Homebrew's openjdk is keg-only, so a shell without it on PATH has no Java and Maestro cannot start.
if ! java -version >/dev/null 2>&1; then
  for jdk in /opt/homebrew/opt/openjdk@17 /opt/homebrew/opt/openjdk /usr/local/opt/openjdk@17; do
    if [[ -x "$jdk/bin/java" ]]; then
      export JAVA_HOME="$jdk" PATH="$jdk/bin:$PATH"
      break
    fi
  done
fi

export MAESTRO_API_URL="$E2E_API_URL"
export MAESTRO_TEST_DATA_TOKEN="$E2E_TEST_DATA_TOKEN"
export MAESTRO_COLLECTOR_EMAIL="$E2E_COLLECTOR_EMAIL"
export MAESTRO_PEER_EMAIL="$E2E_PEER_EMAIL"

# Reduce Motion stills the looping and entering animations, so a screenshot of
# the same screen is the same picture every run.
xcrun simctl spawn "$E2E_SIMULATOR_UDID" defaults write com.apple.Accessibility ReduceMotionEnabled -bool YES
xcrun simctl status_bar "$E2E_SIMULATOR_UDID" override --time "9:41" --batteryState charged --batteryLevel 100

# E2E_CONTENT_SIZE sets the text size for the run (for example accessibility-extra-large, the
# Large text rule's AX3) and puts it back to medium when the run ends, however it ends.
if [[ -n "${E2E_CONTENT_SIZE:-}" ]]; then
  xcrun simctl ui "$E2E_SIMULATOR_UDID" content_size "$E2E_CONTENT_SIZE"
  trap 'xcrun simctl ui "$E2E_SIMULATOR_UDID" content_size medium' EXIT
fi

# A named file, else the regression flows when asked for (all, or those E2E_FLOW_LIST names),
# else this issue's slice flow.
targets=()
if [[ -n "${1:-}" ]]; then
  targets=("$1")
elif [[ "${E2E_FLOWS:-slice}" != regression ]]; then
  targets=("$(slice_flow_path)")
elif [[ -n "${E2E_FLOW_LIST:-}" ]]; then
  for name in $E2E_FLOW_LIST; do targets+=("regression/$name.yaml"); done
else
  targets=("$PWD")
fi
mkdir -p out
started="out/.started"
: > "$started"
code=0
for i in "${!targets[@]}"; do
  [[ "${targets[$i]}" == /* ]] || targets[i]="$PWD/${targets[$i]}"
done
# One Maestro process for every flow: starting one costs about 40 s of JVM and iOS driver setup on
# the hosted runner. A failed flow does not stop the ones after it.
maestro --udid "$E2E_SIMULATOR_UDID" test --test-output-dir "$PWD/out" "${targets[@]}" || code=$?

# A photo read that never reached Vision shows the same screen as a Vision that found nothing, so
# a flow expecting the latter would pass. The app logs it; the log decides.
lost="$(find out -name device-simulator.log -newer "$started" -exec grep -hE '\[identity\].*lost at build' {} + || true)"
if [[ -n "$lost" ]]; then
  echo "The app never sent a Vision request: its photo preparation did not finish." >&2
  printf '%s\n' "$lost" | sed -E 's/.*(\[identity\])/\1/' | tail -20 >&2
  [[ "$code" -ne 0 ]] || code=1
fi
exit "$code"

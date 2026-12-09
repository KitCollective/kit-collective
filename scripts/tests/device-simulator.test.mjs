import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const maestro = fileURLToPath(new URL("../../apps/mobile/.maestro/", import.meta.url));
const udid = "00000000-0000-0000-0000-000000000001";

// A stand-in for `xcrun simctl`: preferences are files in $FAKE_STATE, the installed app a folder.
const xcrun = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_STATE/xcrun.log"
shift
case "$1" in
  list) echo "    KitCollective Device Flows (${udid}) (Booted)" ;;
  spawn)
    key="$FAKE_STATE/pref-$5-$6"
    if [[ "$4" == read ]]; then cat "$key" 2>/dev/null || exit 1; fi
    if [[ "$4" == write ]]; then
      if [[ "$7" == -array ]]; then printf '(\\n    "%s"\\n)\\n' "$8" > "$key"; else echo "$8" > "$key"; fi
    fi ;;
  uninstall) rm -rf "$FAKE_STATE/App.app" ;;
  get_app_container) [[ -d "$FAKE_STATE/App.app" ]] && echo "$FAKE_STATE/App.app" ;;
esac
`;

/** A throwaway git repository holding the flows' scripts, with xcrun, npx and xcodebuild faked. */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "device-simulator-"));
  const mobile = join(dir, "apps/mobile");
  const bin = join(dir, "bin");
  const state = join(dir, "state");
  for (const folder of [join(mobile, ".maestro"), bin, state])
    mkdirSync(folder, { recursive: true });
  for (const name of [
    "build-local.sh",
    "device-lock.sh",
    "simulator.sh",
    "source-stamp.sh",
    "native-cache.sh",
  ]) {
    copyFileSync(join(maestro, name), join(mobile, ".maestro", name));
  }
  writeFileSync(join(mobile, "package.json"), "{}\n");
  writeFileSync(join(dir, ".gitignore"), "bin/\nstate/\ncache/\n.stamps/\n");
  const fake = (name, body) => {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  };
  fake("xcrun", xcrun);
  fake("xcodebuild", "#!/usr/bin/env bash\necho Xcode 0\n");
  fake(
    "npx",
    `#!/usr/bin/env bash
if [[ "$FAKE_EXPO_INSTALLS" == 1 ]]; then mkdir -p "$FAKE_STATE/App.app"; fi
exit "$FAKE_EXPO_CODE"
`,
  );
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "add", "-A"]);
  execFileSync("git", [
    "-C",
    dir,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "commit",
    "-qm",
    "x",
  ]);
  return { dir, mobile, state, bin };
}

function bash({ dir, state, bin }, args, env = {}) {
  return spawnSync("bash", args, {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      FAKE_STATE: state,
      E2E_LOCK_HELD: "1",
      E2E_NATIVE_CACHE: join(dir, "cache"),
      E2E_NATIVE_MIN_FREE_GB: "0",
      E2E_ISSUE: "",
      E2E_SIMULATOR: "",
      E2E_FLOW_FILE: "",
      ...env,
    },
  });
}

const source = (sandbox) => bash(sandbox, ["-c", "source apps/mobile/.maestro/simulator.sh"]);
const calls = ({ state }) => readFileSync(join(state, "xcrun.log"), "utf8").split("\n");
const preference = ({ state }, key) => readFileSync(join(state, `pref--g-${key}`), "utf8");

test("a simulator with the Mac's language gets English and the US keyboard, then restarts", () => {
  const sandbox = repo();
  writeFileSync(join(sandbox.state, "pref--g-AppleLanguages"), '(\n    "da-PT"\n)\n');
  const result = source(sandbox);
  assert.equal(result.status, 0, result.stderr);
  assert.match(preference(sandbox, "AppleLanguages"), /"en-US"/);
  assert.match(preference(sandbox, "AppleLocale"), /^en_US$/m);
  assert.match(preference(sandbox, "AppleKeyboards"), /"en_US@sw=QWERTY;hw=Automatic"/);
  const log = calls(sandbox);
  assert.ok(log.indexOf(`simctl shutdown ${udid}`) > 0, "the simulator was not restarted");
});

test("a simulator that is already set is not restarted", () => {
  const sandbox = repo();
  source(sandbox);
  writeFileSync(join(sandbox.state, "xcrun.log"), "");
  const result = source(sandbox);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    calls(sandbox).filter((call) => / shutdown | defaults write /.test(call)),
    [],
  );
});

test("a build that fails after installing the app is kept in the native cache", () => {
  const sandbox = repo();
  const result = bash(sandbox, ["apps/mobile/.maestro/build-local.sh"], {
    FAKE_EXPO_CODE: "1",
    FAKE_EXPO_INSTALLS: "1",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /keeping this build/);
  assert.ok(existsSync(join(sandbox.mobile, `.maestro/.stamps/app-${udid}`)));
});

test("a build that fails before installing fails, even with an older app on the simulator", () => {
  const sandbox = repo();
  mkdirSync(join(sandbox.state, "App.app"));
  const result = bash(sandbox, ["apps/mobile/.maestro/build-local.sh"], {
    FAKE_EXPO_CODE: "65",
    FAKE_EXPO_INSTALLS: "0",
  });
  assert.equal(result.status, 65, result.stderr);
  assert.ok(!existsSync(join(sandbox.mobile, `.maestro/.stamps/app-${udid}`)));
});

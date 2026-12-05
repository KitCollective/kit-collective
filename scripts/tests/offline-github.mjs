/**
 * Cuts every script test off from real GitHub. Import it first in any test file that spawns a
 * process: it rewrites this process's env, and every child the test spawns inherits it.
 *
 * Why: a test puts a fake `gh` first on PATH, but when the fake cannot be executed (a `#!`
 * interpreter path with a space in it, a sandbox that refuses to exec temp files) the PATH search
 * does not fail. It silently moves on to the real `gh`, logged in through the keychain. That is
 * how a test dispatched real `Device flows` runs on 2026-12-05. With this env the real `gh` has no
 * login (an empty config dir), a token GitHub refuses, and a host that does not resolve, so a call
 * that misses its fake fails loudly instead of reaching GitHub. Each of the three alone is enough.
 */
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The values `gh` sees in every test. `github.invalid` is a reserved name that never resolves. */
export const OFFLINE_GH_ENV = Object.freeze({
  GH_CONFIG_DIR: mkdtempSync(join(tmpdir(), "offline-gh-config-")),
  GH_TOKEN: "offline-test-token",
  GH_HOST: "github.invalid",
});

/** Credentials gh or a script could fall back to (CI sets GITHUB_TOKEN). */
const DROPPED = ["GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"];

for (const name of DROPPED) {
  delete process.env[name];
}
Object.assign(process.env, OFFLINE_GH_ENV);

/**
 * Write an executable fake `name` into `dir` that runs `source` with this Node. A `/bin/sh`
 * wrapper always execs, so the fake never falls through to a real binary later on PATH, whatever
 * the Node path looks like.
 */
export function writeNodeBin(dir, name, source) {
  const script = join(dir, `${name}.cjs`);
  writeFileSync(script, source);
  const bin = join(dir, name);
  const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`;
  writeFileSync(bin, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} "$@"\n`);
  chmodSync(bin, 0o755);
  return bin;
}

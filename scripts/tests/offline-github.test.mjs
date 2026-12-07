import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { OFFLINE_GH_ENV, writeNodeBin } from "./offline-github.mjs";

const TESTS = dirname(fileURLToPath(import.meta.url));

test("a gh call that misses its fake fails instead of reaching GitHub", () => {
  // The 2026-12-05 shape: the fake is first on PATH but cannot be executed (its interpreter path
  // does not exist), so the PATH search moves on to whatever gh comes next, the real one included.
  const dir = mkdtempSync(join(tmpdir(), "broken-fake-gh-"));
  writeFileSync(join(dir, "gh"), "#!/no/such dir/node\n");
  chmodSync(join(dir, "gh"), 0o755);
  // A read, never a write: if the guard ever regresses, this test fails without changing GitHub.
  const result = spawnSync("gh", ["api", "repos/KitCollective/kit-collective"], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
    timeout: 60000,
  });
  assert.notEqual(result.status, 0, `gh reached GitHub: ${result.stdout}`);
  assert.doesNotMatch(result.stdout ?? "", /full_name/);
});

test("the guard leaves gh no login, a refused token and a host that never resolves", () => {
  for (const [name, value] of Object.entries(OFFLINE_GH_ENV)) {
    assert.equal(process.env[name], value, name);
  }
  assert.deepEqual(readdirSync(OFFLINE_GH_ENV.GH_CONFIG_DIR), []);
  assert.equal(process.env.GITHUB_TOKEN, undefined);
});

test("writeNodeBin runs its source with arguments and stdin, from a path with a space", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "node-bin-")), "with space");
  mkdirSync(dir);
  writeNodeBin(
    dir,
    "fake",
    `process.stdout.write(JSON.stringify([process.argv.slice(2), require("fs").readFileSync(0, "utf8")]));`,
  );
  const result = spawnSync("fake", ["a b", "c"], {
    encoding: "utf8",
    input: "in",
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [["a b", "c"], "in"]);
});

// Every file, not only those importing child_process: a script module a test imports may spawn gh.
test("every script test imports the guard first", () => {
  const unguarded = readdirSync(TESTS)
    .filter((name) => name.endsWith(".test.mjs"))
    .filter((name) => {
      const source = readFileSync(join(TESTS, name), "utf8");
      const firstImport = source.split("\n").find((line) => /^import\b/.test(line));
      return !/["']\.\/offline-github\.mjs["'];$/.test(firstImport ?? "");
    });
  assert.deepEqual(unguarded, []);
});

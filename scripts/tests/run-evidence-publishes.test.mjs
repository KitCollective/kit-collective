/**
 * harness-v2/43: the Mac device run publishes through scripts/publish-evidence.mjs and writes
 * nothing to the evidence bucket. The script needs a simulator, so these read its text: no seam
 * a fast test can run exists for the wiring (build, "No fast test can see the behaviour").
 */
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_PATH = join(ROOT, "apps", "mobile", ".maestro", "run-evidence.sh");
const script = readFileSync(SCRIPT_PATH, "utf8").replace(/\r\n/g, "\n");
const code = script
  .split("\n")
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n");

test("the device run writes nothing to the evidence bucket", () => {
  for (const bucket of [
    "upload-run",
    "review-run",
    "R2_",
    "E2E_R2_BUCKET",
    "E2E_EVIDENCE_BASE_URL",
  ]) {
    assert.ok(!code.includes(bucket), `${bucket} is still used by run-evidence.sh`);
  }
});

test("the device run stamps its output with the head and publishes it as app evidence", () => {
  assert.match(code, /publish-evidence\.mjs" --stamp "\$here\/out"/);
  const publish = /publish-evidence\.mjs" [\\]\n([\s\S]*?\$here\/out")/.exec(code)?.[1] ?? "";
  assert.match(publish, /--head "\$sha"/);
  assert.match(publish, /--surface app/);
  assert.match(publish, /--pr "\$pr_number"/);
  assert.match(publish, /--private-issue /);
  assert.match(publish, /--from "\$here\/out"/);
});

test("the device run is valid bash", {
  skip: spawnSync("bash", ["-v"]).error ? "needs bash" : false,
}, () => {
  const result = spawnSync("bash", ["-n", SCRIPT_PATH], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

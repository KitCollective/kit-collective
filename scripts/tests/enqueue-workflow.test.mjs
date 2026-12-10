// harness-v2/72: what the Enqueue workflow file may and may not do. A workflow has no behaviour a
// unit test can run, so these read the file for the few lines the safety of the sweep rests on.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(
  new URL("../../.github/workflows/enqueue.yml", import.meta.url),
  "utf8",
);
const code = source
  .split("\n")
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n");

test("it runs on no pull request event, so a pull request cannot run its own version of it", () => {
  const triggers = code.slice(code.indexOf("\non:"), code.indexOf("\npermissions:"));
  const events = [...triggers.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1]);
  assert.deepEqual(events, ["workflow_run", "schedule", "workflow_dispatch"]);
});

test("it always checks out the default branch, also on a manual run from another ref", () => {
  assert.match(code, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.doesNotMatch(code, /github\.(head_ref|event\.pull_request)/);
});

test("the switch and the ceiling are repository variables, not values in the file", () => {
  assert.match(code, /AUTO_ENQUEUE: \$\{\{ vars\.AUTO_ENQUEUE \}\}/);
  assert.match(code, /AUTO_ENQUEUE_DAILY_CEILING: \$\{\{ vars\.AUTO_ENQUEUE_DAILY_CEILING \}\}/);
});

test("it uses the workflow's own token and no secret", () => {
  assert.doesNotMatch(code, /secrets\./);
  assert.match(code, /GH_TOKEN: \$\{\{ github\.token \}\}/);
});

test("its permissions are the listed ones and no more", () => {
  const block = /\npermissions:\n((?: {2}.+\n)+)/
    .exec(code)?.[1]
    .trim()
    .split("\n")
    .map((l) => l.trim());
  assert.deepEqual(block, [
    "contents: write",
    "pull-requests: write",
    "checks: read",
    "actions: read",
  ]);
});

test("runs do not cancel one another: a sweep in progress finishes", () => {
  assert.match(code, /cancel-in-progress: false/);
});

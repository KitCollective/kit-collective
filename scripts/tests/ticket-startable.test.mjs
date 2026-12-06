import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseBlockedBy, startProblems } from "../ticket-startable.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "ticket-startable.mjs");

function efforts(tickets) {
  const root = mkdtempSync(join(tmpdir(), "startable-"));
  for (const [path, status, blockedBy = "none"] of tickets) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `# T\n\nStatus: ${status}\nMilestone: 1. M\nBlocked by: ${blockedBy}\n`);
  }
  return root;
}

test("parseBlockedBy reads none, same-effort numbers and other efforts", () => {
  assert.deepEqual(parseBlockedBy("none"), []);
  assert.deepEqual(
    parseBlockedBy("1, harness-v2/14").map(({ effort, number }) => ({
      effort,
      number,
    })),
    [
      { effort: undefined, number: "01" },
      { effort: "harness-v2", number: "14" },
    ],
  );
});

test("a ready ticket with merged blockers may start", () => {
  const root = efforts([
    ["a/issues/01-one.md", "merged"],
    ["b/issues/14-x.md", "merged"],
    ["a/issues/02-two.md", "ready", "01, b/14"],
  ]);
  assert.deepEqual(startProblems(join(root, "a/issues/02-two.md")), []);
});

test("a draft ticket may not start, and the reason is named", () => {
  const root = efforts([["a/issues/01-one.md", "draft"]]);
  const problems = startProblems(join(root, "a/issues/01-one.md"));
  assert.deepEqual(problems, ["Status is draft, needs ready"]);
});

test("an unmerged or missing blocker stops it", () => {
  const root = efforts([
    ["a/issues/01-one.md", "built"],
    ["a/issues/02-two.md", "ready", "01, 03, later"],
  ]);
  const problems = startProblems(join(root, "a/issues/02-two.md"));
  assert.equal(problems.length, 3);
  assert.match(problems[0], /blocker 01 .* is built, needs merged/);
  assert.match(problems[1], /blocker 03 not found/);
  assert.match(problems[2], /names no ticket/);
});

test("a fix round accepts a built ticket", () => {
  const root = efforts([["a/issues/01-one.md", "built"]]);
  assert.deepEqual(startProblems(join(root, "a/issues/01-one.md"), { fix: true }), []);
});

test("the command exits 1 and changes nothing for a draft ticket", () => {
  const root = efforts([["a/issues/01-one.md", "draft"]]);
  const run = spawnSync(process.execPath, [SCRIPT, join(root, "a/issues/01-one.md")], {
    encoding: "utf8",
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /not startable: Status is draft/);
});

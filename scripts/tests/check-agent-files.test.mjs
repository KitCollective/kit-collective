import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSkill, checkSpecialist } from "../check-agent-files.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "check-agent-files.mjs");

const procedure = (extra = "") =>
  [
    "---",
    "name: x",
    "description: Use when a thing happens. Not for the other thing; use y.",
    "---",
    "Kind: Procedure",
    "Starts: model",
    "Reads: a file",
    "You own: one result.",
    "## Steps",
    "1. Do it. Done when done.",
    "## Done when",
    "## Needs a yes",
    "## Reply",
    "## Tests",
    extra,
  ].join("\n");

const specialist = (extra = "") =>
  [
    "---",
    "name: x",
    "description: A specialist.",
    "model: opus",
    "tools: Read",
    "---",
    "## Profile",
    "## Phases",
    "## Skills",
    "## Rules",
    "## Hand-over",
    "## Never",
    "## Never changes itself",
    extra,
  ].join("\n");

test("a skill without a Kind line is not in the new format and is skipped", () => {
  assert.equal(checkSkill("---\nname: old\n---\n# Old skill"), null);
});

test("a complete Procedure skill holds", () => {
  assert.deepEqual(checkSkill(procedure()), []);
});

test("a missing section, an em dash and a long file are each named", () => {
  const text = procedure("a \u2014 b").replace("## Reply\n", "") + "\nx".repeat(80);
  const problems = checkSkill(text);
  assert.ok(problems.some((p) => p.includes('"## Reply"')));
  assert.ok(problems.some((p) => p.includes("em dash")));
  assert.ok(problems.some((p) => p.includes("at most 80")));
});

test("a model-started description needs its trigger and neighbour", () => {
  const problems = checkSkill(procedure().replace(/description: .*/, "description: Does things."));
  assert.ok(problems.some((p) => p.includes("Use when")));
});

test("a user-started skill keeps a one-line description", () => {
  const text = procedure().replace(
    /description: .*/,
    "description: Does things.\ndisable-model-invocation: true",
  );
  assert.deepEqual(checkSkill(text), []);
});

test("a specialist file needs every part of the format", () => {
  assert.deepEqual(checkSpecialist(specialist()), []);
  const problems = checkSpecialist(
    specialist().replace("## Hand-over\n", "").replace("tools: Read\n", ""),
  );
  assert.ok(problems.some((p) => p.includes('"## Hand-over"')));
  assert.ok(problems.some((p) => p.includes('"tools:"')));
});

test("an old agent file without a Profile is skipped", () => {
  assert.equal(checkSpecialist("---\nname: lead\n---\nYou are the lead."), null);
});

test("the repository's new-format files hold", () => {
  const run = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
});

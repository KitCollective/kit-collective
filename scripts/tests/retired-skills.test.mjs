import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// harness-v2/02: `build` replaced `implement` and `review` replaced `code-review`.
// History is not rewritten: ADRs, `.scratch/` and the licence note keep the old names.
const HISTORY = [/^docs\/adr\//, /^\.scratch\//, /^\.agents\/skills\/NOTICE\.md$/];

const CALLS = [
  /(^|[^\w.-])\/implement(?![\w-]|\.\w)/,
  /skills\/implement\//,
  /`implement`/,
  /"implement"\s*:/,
  /\bcode-review\b/,
];

export const callsRetiredSkill = (text) => CALLS.some((pattern) => pattern.test(text));

const livingFiles = () =>
  execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean)
    .filter((file) => !HISTORY.some((pattern) => pattern.test(file)))
    .filter((file) => !file.endsWith("retired-skills.test.mjs"));

test("a call to a retired skill is recognised, ordinary words are not", () => {
  assert.equal(callsRetiredSkill("Follow `/implement` for one ticket."), true);
  assert.equal(callsRetiredSkill("Read .agents/skills/implement/SKILL.md"), true);
  assert.equal(callsRetiredSkill("run /code-review on the diff"), true);
  assert.equal(callsRetiredSkill("Follow /implement."), true);
  assert.equal(callsRetiredSkill('    "implement": {'), true);
  assert.equal(callsRetiredSkill("This skill does not implement screens."), false);
  assert.equal(callsRetiredSkill("node scripts/generate-pi-implement-context.mjs"), false);
  assert.equal(callsRetiredSkill("harness/tests/implement-adw.test.mjs"), false);
});

test("no living document, script, setting or skill calls implement or code-review", () => {
  const offenders = [];
  for (const file of livingFiles()) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    text.split(/\r?\n/).forEach((line, index) => {
      if (callsRetiredSkill(line))
        offenders.push(`${file}:${index + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(offenders, []);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SHELL_TOOLS } from "../../../.claude/hooks/shell-command.mjs";

const settings = JSON.parse(
  readFileSync(new URL("../../../.claude/settings.json", import.meta.url), "utf8"),
);

/** The tool names a registered hook runs for. */
function toolsFor(script) {
  const entries = settings.hooks.PreToolUse.filter((entry) =>
    entry.hooks.some((hook) => hook.command.includes(script)),
  );
  assert.equal(entries.length, 1, `${script} is registered once`);
  return entries[0].matcher.split("|").sort();
}

test("the ratchets run for every shell tool", () => {
  assert.deepEqual(toolsFor("cursor-ratchet.mjs"), [...SHELL_TOOLS].sort());
});

test("the holdout guard runs for every shell tool, Read and Grep", () => {
  assert.deepEqual(toolsFor("holdout-guard.mjs"), ["Grep", "Read", ...SHELL_TOOLS].sort());
});

test("the automatic approval stays on Bash alone", () => {
  assert.deepEqual(toolsFor("auto-land-allow.mjs"), ["Bash"]);
});

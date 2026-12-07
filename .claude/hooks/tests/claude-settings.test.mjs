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

test("the settings allow no Linear script", () => {
  const allow = settings.permissions?.allow ?? [];
  assert.deepEqual(
    allow.filter((entry) => entry.includes("linear")),
    [],
  );
});

test("the ratchets run from their new place for every shell tool", () => {
  assert.deepEqual(toolsFor(".claude/hooks/ratchets.mjs"), [...SHELL_TOOLS].sort());
});

test("no hook reads the old place", () => {
  const commands = Object.values(settings.hooks)
    .flat()
    .flatMap((entry) => entry.hooks.map((hook) => hook.command));
  assert.deepEqual(
    commands.filter((command) => /cursor/.test(command)),
    [],
  );
});

test("the holdout guard runs for every shell tool, Read and Grep", () => {
  assert.deepEqual(toolsFor("holdout-guard.mjs"), ["Grep", "Read", ...SHELL_TOOLS].sort());
});

test("the automatic approval stays on Bash alone", () => {
  assert.deepEqual(toolsFor("auto-land-allow.mjs"), ["Bash"]);
});

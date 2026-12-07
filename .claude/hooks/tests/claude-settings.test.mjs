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

/** The tools and command lines that run guard-files.mjs on `event`. */
function guardFiles(event) {
  return (settings.hooks[event] ?? []).flatMap((entry) =>
    entry.hooks
      .filter((hook) => hook.command.includes("guard-files.mjs"))
      .map((hook) => ({ tools: entry.matcher.split("|").sort(), command: hook.command })),
  );
}

const EDIT_TOOLS = ["Edit", "MultiEdit", "NotebookEdit", "Write"];
// Any failure denies: the check's own exit 2, or a checker that cannot start, with a stated route.
const FAILS_CLOSED = / \|\| \{ \[ \$\? = 2 \] \|\| printf .+ >&2; exit 2; \}$/;

test("the guard files check runs before every shell tool and fails closed", () => {
  const shell = guardFiles("PreToolUse").filter(({ tools }) => tools.includes("Bash"));
  assert.equal(shell.length, 1);
  assert.deepEqual(shell[0].tools, [...SHELL_TOOLS].sort());
  assert.match(shell[0].command, FAILS_CLOSED);
});

test("the guard files check runs after every shell command, also a failed one", () => {
  for (const event of ["PostToolUse", "PostToolUseFailure"]) {
    const after = guardFiles(event).filter(({ tools }) => tools.includes("Bash"));
    assert.equal(after.length, 1, event);
    assert.deepEqual(after[0].tools, ["Bash", "PowerShell"], event);
    assert.match(after[0].command, FAILS_CLOSED, event);
  }
});

test("the guard files check sees the editing tools before and after", () => {
  for (const event of ["PreToolUse", "PostToolUse"]) {
    const edits = guardFiles(event).filter(({ tools }) => tools.includes("Write"));
    assert.equal(edits.length, 1, event);
    assert.deepEqual(edits[0].tools, EDIT_TOOLS, event);
  }
});

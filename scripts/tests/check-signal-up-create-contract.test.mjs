import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CREATE_CONTRACT_PATHS,
  leftoverCreateViolations,
  readCreateContractFiles,
  TRIAGE_DIR,
} from "./check-signal-up-create-contract.mjs";

/** Spec literals — independent of current repo files. */
const LEFTOVER = "File it with `Status: triage` (Triage) under `.scratch/triage/issues/`.";
const CONTRACT =
  "**Required**\n- `Status: triage`\n**Forbidden**\n- `Status: ready` or `Status: draft`\n";
const GOOD_FILES = {
  [CREATE_CONTRACT_PATHS.signalUpSkill]: LEFTOVER,
  [CREATE_CONTRACT_PATHS.signalUpRules]: `${LEFTOVER} status \`Triage\``,
  [CREATE_CONTRACT_PATHS.signalUpYaml]: 'short_description: "File a Triage file, Status: triage"',
  [CREATE_CONTRACT_PATHS.scopeRule]: `Follow the \`signal-up\` skill. ${LEFTOVER}`,
  [CREATE_CONTRACT_PATHS.askMe]: LEFTOVER,
  [CREATE_CONTRACT_PATHS.signalUpDocs]: CONTRACT.concat("Triage"),
  [CREATE_CONTRACT_PATHS.proposalDocs]: CONTRACT.concat("Triage"),
  [CREATE_CONTRACT_PATHS.issueTracker]: "| `/signal-up` | A Triage file with `Status: triage` |",
  [CREATE_CONTRACT_PATHS.harnessDocs]: "new Linear issue in **Triage** (the state)",
  [CREATE_CONTRACT_PATHS.agentsMd]: `**Triage**: ${LEFTOVER}`,
  [CREATE_CONTRACT_PATHS.contextMd]: "Out-of-scope bug or debt, filed with `Status: triage`.",
  [CREATE_CONTRACT_PATHS.readme]: "Nothing dispatches by itself. Leftovers get `Status: triage`.",
  [CREATE_CONTRACT_PATHS.workflow]:
    "Never start a ticket with `Status: triage` or `draft`.\nNever set a `triage` or `draft` ticket to `ready`.",
  [CREATE_CONTRACT_PATHS.orchestration]: "A session never claims Triage work, such as `signal-up`.",
  [CREATE_CONTRACT_PATHS.ciWorkflow]:
    "run: node --test scripts/tests/check-signal-up-create-contract.test.mjs",
};

function violationsWith(path, source) {
  return leftoverCreateViolations({ ...GOOD_FILES, [path]: source });
}

test("good create-contract fixtures have no leftover Backlog violations", () => {
  assert.deepEqual(leftoverCreateViolations(GOOD_FILES), []);
});

test("fails when signal-up rules file leftovers into Backlog", () => {
  const files = { ...GOOD_FILES };
  files[CREATE_CONTRACT_PATHS.signalUpRules] =
    "Create a Linear issue: status `Backlog`, label `signal-up` only.";
  const missing = leftoverCreateViolations(files);
  assert.ok(missing.some((item) => item.includes("Backlog")));
});

test("fails when proposal docs create with dispatch.state", () => {
  const files = { ...GOOD_FILES };
  files[CREATE_CONTRACT_PATHS.proposalDocs] = "Status = `dispatch.state`\nLabel: `proposal` only";
  const missing = leftoverCreateViolations(files);
  assert.ok(missing.some((item) => item.includes("dispatch.state")));
});

test("fails when scope-signal-up pairs signal-up with needs-triage", () => {
  const files = { ...GOOD_FILES };
  files[CREATE_CONTRACT_PATHS.scopeRule] =
    "new `Triage` issue, labels `signal-up` + `needs-triage`";
  const missing = leftoverCreateViolations(files);
  assert.ok(missing.some((item) => item.includes("needs-triage")));
});

test("fails when README treats Cloud Agents as execute/dispatch", () => {
  const files = { ...GOOD_FILES };
  files[CREATE_CONTRACT_PATHS.readme] =
    "Cursor Cloud Agents execute. Nothing dispatches by itself. `Status: triage`.";
  const missing = leftoverCreateViolations(files);
  assert.ok(missing.some((item) => item.includes("Cloud Agents")));
});

test("fails when the required test job omits the create-contract check", () => {
  const files = { ...GOOD_FILES };
  files[CREATE_CONTRACT_PATHS.ciWorkflow] = "run: pnpm test";
  const missing = leftoverCreateViolations(files);
  assert.ok(missing.some((item) => item.includes("check-signal-up-create-contract")));
});

test("fails when a leftover is filed as startable work", () => {
  for (const source of [
    `${LEFTOVER} Or file it as \`Status: ready\`.`,
    `${LEFTOVER} Create a new file with \`Status: draft\`.`,
  ]) {
    assert.notDeepEqual(violationsWith(CREATE_CONTRACT_PATHS.signalUpRules, source), []);
  }
});

test("fails when a leftover instruction drops the triage status", () => {
  const missing = violationsWith(CREATE_CONTRACT_PATHS.askMe, "File it under Triage.");
  assert.ok(missing.some((item) => item.includes("Status: triage")));
});

test("fails when a create contract stops forbidding ready and draft", () => {
  const missing = violationsWith(
    CREATE_CONTRACT_PATHS.signalUpDocs,
    "Triage\n**Required**\n- `Status: triage`\n**Forbidden**\n- delegate\n",
  );
  assert.ok(missing.some((item) => item.includes("does not forbid")));
});

test("fails when a leftover file in the triage folder is startable", () => {
  const path = `${TRIAGE_DIR}/2026-12-04-example.md`;
  assert.deepEqual(violationsWith(path, "# A\n\nStatus: triage\n"), []);
  assert.notDeepEqual(violationsWith(path, "# A\n\nStatus: ready\n"), []);
  assert.notDeepEqual(violationsWith(path, "# A\n"), []);
});

test("fails when WORKFLOW.md lets a session start a leftover", () => {
  const missing = violationsWith(CREATE_CONTRACT_PATHS.workflow, "Start anything.");
  assert.ok(missing.some((item) => item.includes("never-start-Triage")));
});

test("repo create-contract files must not file leftovers into Backlog", () => {
  assert.deepEqual(leftoverCreateViolations(readCreateContractFiles()), []);
});

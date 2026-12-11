import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import {
  ACCEPTED_RISKS,
  DOCUMENTED_TRIGGERS,
  DOUBT_RULE,
  NO_TRIGGER_RULE,
  RISK_RULE,
} from "../../src/attention/index.js";
import { checkAgainstDocs } from "./check-against-docs.js";

const workflowPath = fileURLToPath(new URL("../../../../WORKFLOW.md", import.meta.url));
const workflow = readFileSync(workflowPath, "utf8");

const GATE =
  "changes to a gate, the ruleset, branch protection or the CI workflows that enforce them (`.github/**`, `scripts/non-claude-review.mjs`, the merge scripts, this file)";
const SAMPLE = `# Agent workflow

An attention trigger makes the pull request wait. The triggers: auth, secrets and env; money; ${GATE}; #676 and anything Nicklas flags. Hooks are no trigger.
`;
const SAMPLE_TRIGGERS = [
  { phrase: "auth, secrets and env" },
  { phrase: "money" },
  { phrase: GATE },
  { phrase: "#676 and anything Nicklas flags" },
];

describe("checkAgainstDocs", () => {
  test("reports no drift when the code carries exactly the documented list", () => {
    const drift = checkAgainstDocs(SAMPLE, SAMPLE_TRIGGERS);
    expect(drift.problem).toBeNull();
    expect(drift.documented).toEqual(SAMPLE_TRIGGERS.map((trigger) => trigger.phrase));
    expect(drift.missingInCode).toEqual([]);
    expect(drift.missingInDocs).toEqual([]);
  });

  test("reports a trigger removed from the docs", () => {
    const drift = checkAgainstDocs(SAMPLE.replace("money; ", ""), SAMPLE_TRIGGERS);
    expect(drift.missingInDocs).toEqual(["money"]);
    expect(drift.missingInCode).toEqual([]);
  });

  test("reports a trigger added to the docs", () => {
    const drift = checkAgainstDocs(
      SAMPLE.replace("money; ", "money; vendor contracts; "),
      SAMPLE_TRIGGERS,
    );
    expect(drift.missingInCode).toEqual(["vendor contracts"]);
    expect(drift.missingInDocs).toEqual([]);
  });

  test("reports a reworded trigger in both directions", () => {
    const drift = checkAgainstDocs(SAMPLE.replace("money;", "money and pricing;"), SAMPLE_TRIGGERS);
    expect(drift.missingInCode).toEqual(["money and pricing"]);
    expect(drift.missingInDocs).toEqual(["money"]);
  });

  test("reports a change inside a parenthesis, where a semicolon or full stop does not split", () => {
    const drift = checkAgainstDocs(
      SAMPLE.replace("this file)", "this file; Dockerfile.)"),
      SAMPLE_TRIGGERS,
    );
    expect(drift.missingInDocs).toEqual([GATE]);
    expect(drift.missingInCode).toEqual([GATE.replace("this file)", "this file; Dockerfile.)")]);
  });

  test("reports a trigger the code carries that the docs never had", () => {
    const drift = checkAgainstDocs(SAMPLE, [...SAMPLE_TRIGGERS, { phrase: "weekend merges" }]);
    expect(drift.missingInDocs).toEqual(["weekend merges"]);
  });

  test("reports a problem when the list is gone or doubled", () => {
    expect(checkAgainstDocs("no list here", SAMPLE_TRIGGERS).problem).not.toBeNull();
    expect(checkAgainstDocs(`${SAMPLE}\n${SAMPLE}`, SAMPLE_TRIGGERS).problem).not.toBeNull();
  });
});

describe("the code and WORKFLOW.md", () => {
  test("carry the same attention triggers, word for word", () => {
    const drift = checkAgainstDocs(workflow, DOCUMENTED_TRIGGERS);
    expect(drift).toEqual({
      problem: null,
      documented: DOCUMENTED_TRIGGERS.map((trigger) => trigger.phrase),
      missingInCode: [],
      missingInDocs: [],
    });
  });

  test("state the Risk rule, the accepted Risk values, the no-trigger rule and the doubt rule the code carries", () => {
    expect(workflow).toContain(RISK_RULE);
    expect(workflow).toContain(NO_TRIGGER_RULE);
    expect(workflow).toContain(DOUBT_RULE);
    const accepted = /copies the ticket's `Risk:` line \(([^)]*)\)/.exec(workflow)?.[1];
    expect(accepted?.split(" or ").map((value) => value.replace(/`/g, ""))).toEqual([
      ...ACCEPTED_RISKS,
    ]);
  });
});

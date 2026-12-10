// harness-v2/72: when a pull request may enter the merge queue without a person. One function, facts
// in, one answer out: every refusal has its own code and its own test, and the baseline is a pull
// request that passes, so a test that removes a condition shows the refusal go away.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { breakerOpen, decide } from "../lib/enqueue-decision.mjs";

const HEAD = "a".repeat(40);

/** A pull request that may enter the queue. `change` overrides one fact. */
function facts(change = {}) {
  return {
    switchOn: true,
    ceilingReached: false,
    breakerOpen: false,
    pr: {
      state: "open",
      draft: false,
      base: "development",
      mergeStateStatus: "CLEAN",
      queued: false,
      labels: [],
      body: "What changed.\n\nRisk: low\n",
    },
    files: ["scripts/tests/some.test.mjs"],
    required: ["test", "non-claude-review"],
    checks: { test: "success", "non-claude-review": "success" },
    review: {
      conclusion: "success",
      summary: "Approved, round 1 of 3 (z-ai/glm-5.3-flash)",
      round: 1,
    },
    reviews: [],
    reviewRun: "success",
    ...change,
  };
}

/** The baseline with one change to the pull request itself. */
const withPr = (change) => facts({ pr: { ...facts().pr, ...change } });

const refused = (code, input) => {
  const answer = decide(input);
  assert.equal(answer.enqueue, false, `expected a refusal, got ${JSON.stringify(answer)}`);
  assert.equal(answer.code, code, answer.reason);
  assert.ok(answer.reason.length > 0);
};

test("a green, reviewed pull request with no attention trigger enters the queue", () => {
  assert.deepEqual(decide(facts()), { enqueue: true, code: "ok", reason: "all conditions hold" });
});

test("the switch off: nothing enters the queue", () => {
  refused("switch-off", facts({ switchOn: false }));
});

test("a pull request that is not open is left alone", () => {
  refused("not-open", withPr({ state: "closed" }));
});

test("a draft is left alone", () => {
  refused("draft", withPr({ draft: true }));
});

test("only a pull request into development is considered", () => {
  refused("wrong-base", withPr({ base: "staging" }));
});

test("a pull request already in the queue is not queued again", () => {
  refused("already-queued", withPr({ queued: true }));
});

test("a pull request that is not CLEAN is refused", () => {
  for (const state of ["BLOCKED", "BEHIND", "DIRTY", "UNKNOWN", "UNSTABLE", "HAS_HOOKS"]) {
    refused("not-clean", withPr({ mergeStateStatus: state }));
  }
});

test("a required check that is not green on the head is refused", () => {
  for (const conclusion of [
    "failure",
    "cancelled",
    "skipped",
    "neutral",
    "action_required",
    null,
  ]) {
    refused(
      "check-not-green",
      facts({ checks: { test: conclusion, "non-claude-review": "success" } }),
    );
  }
});

test("a required check that has not reported at all is refused", () => {
  refused("check-not-green", facts({ checks: { "non-claude-review": "success" } }));
});

test("with no list of required checks, nothing is queued", () => {
  refused("no-required-checks", facts({ required: [] }));
});

test("no review verdict on the head is refused", () => {
  refused("no-review", facts({ review: null }));
});

test("the Non-Claude review workflow run on the head must have succeeded: the verdict check run alone is not believed", () => {
  for (const reviewRun of [null, undefined, "failure", "cancelled", "skipped"]) {
    refused("no-review", facts({ reviewRun }));
  }
});

test("a review that did not succeed is refused", () => {
  refused(
    "no-review",
    facts({ review: { conclusion: "failure", summary: "Changes requested", round: 2 } }),
  );
  refused(
    "no-review",
    facts({
      review: { conclusion: "action_required", summary: "No review: no usable answer", round: 0 },
    }),
  );
});

test("a verdict whose round cannot be read is no review: the rounds cannot be counted", () => {
  for (const round of [Number.NaN, undefined, null, "2"]) {
    refused("no-review", facts({ review: { conclusion: "success", summary: "Approved", round } }));
  }
});

test("the breaker opens on three failures in a row, newest first, and pending ones do not count", () => {
  assert.equal(breakerOpen(["fail", "fail", "fail"]), true);
  assert.equal(breakerOpen(["fail", "pending", "fail", "fail", "ok"]), true);
  assert.equal(breakerOpen(["fail", "fail", "ok", "fail"]), false);
  assert.equal(breakerOpen(["ok", "fail", "fail", "fail"]), false);
  assert.equal(breakerOpen(["fail", "fail"]), false);
  assert.equal(breakerOpen(["pending", "pending", "pending"]), false);
  assert.equal(breakerOpen([]), false);
  assert.equal(breakerOpen(["fail", "fail", "fail", "ok"], 4), false);
});

test("a head that only passed because Nicklas lifted the round limit is attention", () => {
  refused(
    "round-limit",
    facts({
      review: {
        conclusion: "success",
        summary:
          "Round limit reached: round 3 of 3 left a blocking finding open. Lifted by Nicklas's `merge 747` on this head.",
        round: 3,
      },
    }),
  );
});

test("more than three review rounds is attention", () => {
  refused(
    "round-limit",
    facts({ review: { conclusion: "success", summary: "Approved, round 4", round: 4 } }),
  );
});

test("a review that read the pull request as high risk is attention", () => {
  refused(
    "high-risk-review",
    facts({
      review: {
        conclusion: "success",
        summary: "High risk. Approved, round 1 of 3 (z-ai/glm-5.3-flash)",
        round: 1,
      },
    }),
  );
});

test("a changed path on the high-risk list is attention", () => {
  for (const file of [
    "WORKFLOW.md",
    "scripts/non-claude-review.mjs",
    "scripts/lib/review-risk.mjs",
    "packages/db/migrations/0001_x.sql",
    "apps/api/src/auth/guard.ts",
    "Dockerfile",
  ]) {
    refused("high-risk-path", facts({ files: ["docs/a.md", file] }));
  }
});

test("anything under .github is attention, workflows and rulesets alike", () => {
  for (const file of [
    ".github/workflows/enqueue.yml",
    ".github/rulesets/lane-development.json",
    ".github/CODEOWNERS",
  ]) {
    refused("high-risk-path", facts({ files: [file] }));
  }
});

test("a rename out of a high-risk path counts under the old name too", () => {
  refused("high-risk-path", facts({ files: ["docs/moved.md"], renamedFrom: ["WORKFLOW.md"] }));
});

test("the label needs-nicklas is attention", () => {
  refused("flagged", withPr({ labels: ["needs-nicklas"] }));
});

test("a pull request description with a Decided by Nicklas section is attention", () => {
  refused(
    "decided",
    withPr({ body: "Why.\n\n## Decided by Nicklas\n\n- Decision: x\n\nRisk: low\n" }),
  );
});

test("a Risk line is required: no line is attention", () => {
  refused("risk-line", withPr({ body: "What changed. No risk line here." }));
  refused("risk-line", withPr({ body: null }));
});

test("Risk: high is attention", () => {
  refused("risk-line", withPr({ body: "Risk: high\n" }));
});

test("a Risk line that says anything but low or normal is attention", () => {
  for (const body of ["Risk: tiny\n", "Risk:\n", "risk: lowest\n", "Risk low\n"]) {
    refused("risk-line", withPr({ body }));
  }
});

test("Risk: normal and a lower-case line are accepted", () => {
  assert.equal(decide(withPr({ body: "Risk: normal\n" })).enqueue, true);
  assert.equal(decide(withPr({ body: "x\nrisk: LOW\n" })).enqueue, true);
});

test("a Risk line inside a code fence or an HTML comment does not count", () => {
  refused("risk-line", withPr({ body: "```\nRisk: low\n```\n" }));
  refused("risk-line", withPr({ body: "<!--\nRisk: low\n-->\n" }));
});

test("an open request for changes blocks", () => {
  refused(
    "blocking-review",
    facts({ reviews: [{ user: 7, state: "CHANGES_REQUESTED", commit: HEAD }] }),
  );
});

test("a request for changes that the same person later approved or dismissed does not block", () => {
  for (const later of ["APPROVED", "DISMISSED"]) {
    const reviews = [
      { user: 7, state: "CHANGES_REQUESTED", commit: HEAD },
      { user: 7, state: later, commit: HEAD },
    ];
    assert.equal(decide(facts({ reviews })).enqueue, true, later);
  }
});

test("a comment-only review does not block, and one person's approval does not clear another's request", () => {
  assert.equal(
    decide(facts({ reviews: [{ user: 7, state: "COMMENTED", commit: HEAD }] })).enqueue,
    true,
  );
  refused(
    "blocking-review",
    facts({
      reviews: [
        { user: 7, state: "CHANGES_REQUESTED", commit: HEAD },
        { user: 8, state: "APPROVED", commit: HEAD },
      ],
    }),
  );
});

test("a later comment by the same person does not take back a request for changes", () => {
  refused(
    "blocking-review",
    facts({
      reviews: [
        { user: 7, state: "CHANGES_REQUESTED", commit: HEAD },
        { user: 7, state: "COMMENTED", commit: HEAD },
      ],
    }),
  );
});

test("the daily ceiling stops it", () => {
  refused("ceiling", facts({ ceilingReached: true }));
});

test("an open breaker stops it", () => {
  refused("breaker", facts({ breakerOpen: true }));
});

test("the first refusal in a fixed order is the one reported", () => {
  const input = facts({ switchOn: false, ceilingReached: true, breakerOpen: true });
  input.pr = { ...input.pr, draft: true, labels: ["needs-nicklas"] };
  assert.equal(decide(input).code, "switch-off");
});

test("it reads only the facts it is given: a verdict or head named in the description changes nothing", () => {
  const body = `Risk: low\nreview: Approved, round 1 of 3\nhead: ${HEAD}\nchecks: all green\n`;
  refused(
    "check-not-green",
    facts({
      pr: { ...facts().pr, body },
      checks: { test: "failure", "non-claude-review": "success" },
    }),
  );
  refused("no-review", facts({ pr: { ...facts().pr, body }, review: null }));
});

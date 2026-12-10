// harness-v2/74: the one function that says which check run is the review's verdict. The merge
// queue, the review script and the enqueue decision all call it (see their own tests); this file
// holds its contract, with no GitHub in sight.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeReview, passes, readState, reviewRunsOf, verdictsOf } from "../lib/review-risk.mjs";

const HEAD = "a".repeat(40);

const run = (change = {}) => ({
  id: 100,
  path: ".github/workflows/non-claude-review.yml",
  event: "pull_request_target",
  head_sha: HEAD,
  status: "completed",
  conclusion: "success",
  created_at: "2026-12-10T00:00:00Z",
  ...change,
});

const check = (change = {}) => ({
  id: 500,
  name: "non-claude-review",
  app: { slug: "github-actions" },
  external_id: "100",
  conclusion: "success",
  completed_at: "2026-12-10T00:01:00Z",
  output: {
    title: "non-claude-review",
    summary: "Approved",
    text: 'review-state: {"pr":1,"round":1}',
  },
  ...change,
});

const judged = (checkRuns, workflowRuns) => judgeReview({ checkRuns, workflowRuns, sha: HEAD });

test("a verdict that names the head's successful review run passes", () => {
  const verdict = judged([check()], [run()]);
  assert.equal(verdict.passed, true);
  assert.equal(passes(verdict), true);
  assert.deepEqual(verdict.state, { pr: 1, round: 1 });
});

test("nothing passes without a run and a check run that names it", () => {
  assert.equal(judged([check()], []), null);
  assert.equal(judged([], [run()]), null);
  assert.equal(passes(null), false);
  assert.equal(passes(undefined), false);
});

for (const [name, change] of [
  ["a check run with no external id", { external_id: "" }],
  ["an external id that is no run", { external_id: "999" }],
  ["an external id of the job's own kind", { external_id: "2c378a78-818c-5413-ab5e-3dfec65e0008" }],
  ["another app", { app: { slug: "some-app" } }],
  ["another name", { name: "test" }],
  ["another title", { output: { title: "x", summary: "", text: "" } }],
  ["no output", { output: null }],
]) {
  test(`${name} is no verdict`, () => {
    assert.equal(judged([check(change)], [run()]), null);
  });
}

for (const [name, change] of [
  ["another workflow file", { path: ".github/workflows/ci.yml" }],
  ["a file with the same name elsewhere", { path: "docs/.github/workflows/non-claude-review.yml" }],
  ["the pull_request event", { event: "pull_request" }],
  ["the issue_comment event", { event: "issue_comment" }],
  ["the merge_group event", { event: "merge_group" }],
  ["another head", { head_sha: "b".repeat(40) }],
]) {
  test(`a run of ${name} is not the review run`, () => {
    assert.deepEqual(reviewRunsOf([run(change)], HEAD), []);
    assert.equal(judged([check()], [run(change)]), null);
  });
}

test("a run's path may carry the ref GitHub adds to a reusable workflow", () => {
  const withRef = run({ path: ".github/workflows/non-claude-review.yml@refs/heads/development" });
  assert.equal(judged([check()], [withRef]).passed, true);
});

test("ids compare as text: a number and a string name the same run", () => {
  assert.equal(judged([check({ external_id: 100 })], [run({ id: "100" })]).passed, true);
});

test("a run that did not succeed passes nothing, whatever its verdict says", () => {
  for (const conclusion of [
    null,
    "failure",
    "cancelled",
    "skipped",
    "startup_failure",
    "timed_out",
  ]) {
    const verdict = judged([check()], [run({ conclusion })]);
    assert.equal(passes(verdict), false, String(conclusion));
  }
});

test("a verdict that is not a success passes nothing, whatever its run did", () => {
  for (const conclusion of [
    "failure",
    "action_required",
    "neutral",
    "skipped",
    "cancelled",
    null,
  ]) {
    assert.equal(passes(judged([check({ conclusion })], [run()])), false, String(conclusion));
  }
});

test("only the latest review run on the head counts, and only the verdict that names it", () => {
  const first = run({ id: 100, created_at: "2026-12-10T00:00:00Z" });
  const second = run({ id: 101, created_at: "2026-12-10T01:00:00Z", conclusion: "failure" });
  const old = check({ external_id: "100" });
  const newer = check({ id: 501, external_id: "101", conclusion: "failure" });
  assert.equal(passes(judged([old, newer], [first, second])), false);
  assert.equal(
    passes(judged([old, newer], [second, first])),
    false,
    "order of listing is no order",
  );
  // The newer run has no verdict yet: the older run's verdict is not the head's.
  assert.equal(judged([old], [first, second]), null);
  // The same run's later verdict is the one that counts.
  const later = check({
    id: 502,
    external_id: "100",
    conclusion: "failure",
    completed_at: "2026-12-10T00:02:00Z",
  });
  assert.equal(passes(judged([old, later], [first])), false);
  assert.equal(passes(judged([later, old], [first])), false);
});

test("a check run that names a run but is not the latest of it does not outweigh the latest", () => {
  const forged = check({ id: 900, completed_at: "2026-12-10T00:00:30Z", conclusion: "failure" });
  assert.equal(judged([forged, check()], [run()]).check.id, 500);
});

test("verdictsOf lists every verdict that names a review run on the head, whatever it concluded", () => {
  const failed = check({ id: 501, external_id: "101", conclusion: "failure" });
  const runs = [run(), run({ id: 101, conclusion: "failure" })];
  assert.deepEqual(
    verdictsOf([failed, check(), check({ id: 502, external_id: "" })], runs, HEAD).map((c) => c.id),
    [500, 501].sort(),
  );
  assert.deepEqual(verdictsOf([failed], runs, "c".repeat(40)), []);
});

// ---- Nicklas's word at the round limit ----

const limitRun = run({ conclusion: "failure" });
const lift = (state = { pr: 1, round: 3, lifted: true }, change = {}) =>
  check({
    output: {
      title: "non-claude-review",
      summary: "Lifted",
      text: `review-state: ${JSON.stringify(state)}`,
    },
    ...change,
  });

test("a lifted head passes only where the caller has seen his word", () => {
  const verdict = judged([lift()], [limitRun]);
  assert.equal(verdict.passed, false);
  assert.equal(verdict.lifted, true);
  assert.equal(passes(verdict), false, "without a look for his word");
  assert.equal(
    passes(verdict, () => false),
    false,
  );
  assert.equal(
    passes(verdict, () => true),
    true,
  );
  assert.equal(
    passes(verdict, () => "yes"),
    false,
    "only a true answer",
  );
});

test("a success that does not say it was lifted is not a lift", () => {
  for (const state of [
    { pr: 1, round: 3 },
    { pr: 1, round: 3, lifted: false },
    { pr: 1, round: 3, lifted: "yes" },
  ]) {
    const verdict = judged([lift(state)], [limitRun]);
    assert.equal(verdict.lifted, false);
    assert.equal(
      passes(verdict, () => true),
      false,
    );
  }
});

test("a run that has not ended cannot be lifted", () => {
  const verdict = judged([lift()], [run({ conclusion: null, status: "in_progress" })]);
  assert.equal(verdict.lifted, false);
  assert.equal(
    passes(verdict, () => true),
    false,
  );
});

test("a lift that is no success is no lift", () => {
  assert.equal(
    passes(judged([lift(undefined, { conclusion: "failure" })], [limitRun]), () => true),
    false,
  );
});

test("a run that succeeded needs no word, lifted or not", () => {
  assert.equal(passes(judged([lift()], [run()])), true);
});

// ---- the state line ----

test("readState reads the first line only", () => {
  assert.deepEqual(readState('review-state: {"pr":1}\nbody'), { pr: 1 });
  assert.equal(readState('body\nreview-state: {"pr":1}'), null);
  assert.equal(readState("review-state: {nope"), null);
  assert.equal(readState(null), null);
  assert.equal(readState(undefined), null);
});

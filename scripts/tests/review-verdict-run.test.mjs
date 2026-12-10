// harness-v2/74: the one function that says which check run is the review's verdict. The merge
// queue, the review script and the enqueue decision all call it (see their own tests); this file
// holds its contract, with no GitHub in sight.
//
// A check run is a verdict only when the log of the review run it names says it is: any workflow
// with `checks: write` can write a check run that cites a run's id and says anything, but no
// workflow can write another run's log.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkIdOfLog,
  judgeReview,
  passes,
  readRunLog,
  readState,
  reviewRunsOf,
  verdictsOf,
  withVerdictIds,
} from "../lib/review-risk.mjs";

const HEAD = "a".repeat(40);

/** A review run whose own log names check run 500. */
const run = (change = {}) => ({
  id: 100,
  path: ".github/workflows/non-claude-review.yml",
  event: "pull_request_target",
  head_sha: HEAD,
  status: "completed",
  conclusion: "success",
  created_at: "2026-12-10T00:00:00Z",
  verdict_check_id: "500",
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

test("a verdict that the head's successful review run names passes", () => {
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

test("ids compare as text: a number and a string name the same run and the same check run", () => {
  assert.equal(
    judged([check({ external_id: 100, id: "500" })], [run({ id: "100", verdict_check_id: 500 })])
      .passed,
    true,
  );
});

// ---- the log is what makes a check run the verdict ----

test("a run whose log names no check run has no verdict", () => {
  for (const verdict_check_id of [undefined, null, ""]) {
    assert.equal(judged([check()], [run({ verdict_check_id })]), null, String(verdict_check_id));
  }
});

test("a check run that cites the run is not its verdict when the log names another", () => {
  const forged = check({ id: 900, completed_at: "2026-12-10T00:09:00Z", conclusion: "success" });
  // The run's log names 500; the later check run, which cites the same run, is not it.
  const verdict = judged([check({ conclusion: "failure" }), forged], [run()]);
  assert.equal(verdict.check.id, 500);
  assert.equal(verdict.check.conclusion, "failure");
  assert.equal(passes(verdict), false, "a forged success cannot turn the run's own failure");
});

test("a forged check run, early or late, never changes what the verdict says", () => {
  const text = 'review-state: {"pr":1,"round":1,"decided":"decided:0","open":[]}';
  const early = check({ id: 400, completed_at: "2026-12-10T00:00:10Z" });
  const late = check({
    id: 900,
    completed_at: "2026-12-10T00:09:00Z",
    output: { title: "non-claude-review", summary: "Approved, forged", text },
  });
  for (const order of [
    [early, check(), late],
    [late, check(), early],
  ]) {
    const verdict = judged(order, [run()]);
    assert.equal(verdict.check.id, 500);
    assert.equal(verdict.check.output.summary, "Approved");
    assert.deepEqual(verdict.state, { pr: 1, round: 1 });
  }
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

test("only the latest review run on the head counts, and only the verdict its log names", () => {
  const first = run({ id: 100, created_at: "2026-12-10T00:00:00Z" });
  const second = run({
    id: 101,
    created_at: "2026-12-10T01:00:00Z",
    conclusion: "failure",
    verdict_check_id: "501",
  });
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
});

test("verdictsOf lists every verdict a review run on the head names, whatever it concluded", () => {
  const failed = check({ id: 501, external_id: "101", conclusion: "failure" });
  const runs = [run(), run({ id: 101, conclusion: "failure", verdict_check_id: "501" })];
  assert.deepEqual(
    verdictsOf([failed, check(), check({ id: 502, external_id: "" })], runs, HEAD).map((c) => c.id),
    [500, 501].sort(),
  );
  assert.deepEqual(verdictsOf([failed], runs, "c".repeat(40)), []);
});

// ---- Nicklas's word at the round limit ----

/** The run that reached the limit: it ended in failure, and its own verdict says a finding is open. */
const limitRun = run({ conclusion: "failure" });
const limit = (state = { pr: 1, round: 3, open: [{ id: "R1-1" }] }, change = {}) =>
  check({
    conclusion: "failure",
    output: {
      title: "non-claude-review",
      summary: "Round limit reached",
      text: `review-state: ${JSON.stringify(state)}`,
    },
    ...change,
  });

test("a head at the round limit passes only where the caller has seen his word", () => {
  const verdict = judged([limit()], [limitRun]);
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

test("his word counts from the head's first verdict, not from the latest", () => {
  const first = run({ id: 100, conclusion: "failure", verdict_check_id: "500" });
  const second = run({
    id: 101,
    conclusion: "failure",
    created_at: "2026-12-10T01:00:00Z",
    verdict_check_id: "501",
  });
  const verdict = judged(
    [
      limit(undefined, { id: 500, completed_at: "2026-12-10T00:01:00Z" }),
      limit(undefined, { id: 501, external_id: "101", completed_at: "2026-12-10T01:01:00Z" }),
    ],
    [first, second],
  );
  assert.equal(verdict.after, "2026-12-10T00:01:00Z");
});

test("a verdict that is not at the limit is no lift, whatever its run did", () => {
  for (const state of [
    { pr: 1, round: 2, open: [{ id: "R1-1" }] },
    { pr: 1, round: 3, open: [] },
    { pr: 1, round: 3 },
    null,
  ]) {
    const verdict = judged([limit(state)], [limitRun]);
    assert.equal(verdict.lifted, false, JSON.stringify(state));
    assert.equal(
      passes(verdict, () => true),
      false,
    );
  }
});

test("a success that says it was lifted, written by anyone else, is no verdict", () => {
  // The comment run writes this one to turn the pull request's check green; the log of the run
  // that reached the limit does not name it, so nobody believes what it says.
  const lifted = check({
    id: 700,
    output: {
      title: "non-claude-review",
      summary: "Lifted",
      text: `review-state: ${JSON.stringify({ pr: 1, round: 3, open: [{ id: "R1-1" }], lifted: true })}`,
    },
  });
  assert.equal(judged([lifted], [run({ conclusion: "failure", verdict_check_id: "800" })]), null);
});

test("a run that has not ended cannot be lifted", () => {
  const verdict = judged([limit()], [run({ conclusion: null, status: "in_progress" })]);
  assert.equal(verdict.lifted, false);
  assert.equal(
    passes(verdict, () => true),
    false,
  );
});

test("a run that succeeded needs no word", () => {
  assert.equal(passes(judged([check()], [run()])), true);
});

// ---- the log ----

const logOf = (...lines) =>
  lines.map((line, at) => `2026-12-10T00:00:0${at}.1234567Z ${line}`).join("\n");

test("checkIdOfLog reads the one line the script printed", () => {
  assert.equal(
    checkIdOfLog(logOf("Run node scripts/x", "verdict-check-run: 148885", "done")),
    "148885",
  );
  assert.equal(checkIdOfLog(`${logOf("verdict-check-run: 7")}\n`), "7");
});

test("checkIdOfLog reads a line with colour codes around it", () => {
  assert.equal(checkIdOfLog(logOf("\u001b[36;1mverdict-check-run: 42\u001b[0m")), "42");
});

test("checkIdOfLog gives no id for no line, for two lines, or for a line that is not the script's", () => {
  assert.equal(checkIdOfLog(logOf("nothing here")), null);
  assert.equal(checkIdOfLog(""), null);
  assert.equal(checkIdOfLog(null), null);
  // Text a pull request got the job to print, on a line of its own, makes the log ambiguous.
  assert.equal(checkIdOfLog(logOf("verdict-check-run: 1", "verdict-check-run: 2")), null);
  assert.equal(checkIdOfLog(logOf("verdict-check-run: 1", "verdict-check-run: 1")), null);
  // Not at the start of a line: a quotation, a path, a message.
  assert.equal(checkIdOfLog(logOf("see verdict-check-run: 5")), null);
  assert.equal(checkIdOfLog("verdict-check-run: 5"), null, "no timestamp: not the runner's line");
  assert.equal(checkIdOfLog(logOf("verdict-check-run: 5 and more")), null);
  assert.equal(checkIdOfLog(logOf("verdict-check-run: five")), null);
});

test("withVerdictIds reads the log of the runs a check run cites, and no other", () => {
  const read = [];
  const readLog = (id) => {
    read.push(String(id));
    return logOf(`verdict-check-run: ${id === 100 ? 500 : 999}`);
  };
  const runs = [
    run({ id: 100, verdict_check_id: undefined }),
    run({ id: 101, verdict_check_id: undefined }),
  ];
  const named = withVerdictIds(
    runs,
    [check(), check({ id: 7, name: "test", external_id: "101" })],
    readLog,
  );
  assert.deepEqual(read, ["100"], "a check run of another name points nowhere");
  assert.equal(named[0].verdict_check_id, "500");
  assert.equal(named[1].verdict_check_id, undefined);
  assert.equal(judged([check()], [named[0]])?.passed, true);
});

test("withVerdictIds gives no id for a log that cannot be read", () => {
  const [named] = withVerdictIds([run({ verdict_check_id: undefined })], [check()], () => null);
  assert.equal(named.verdict_check_id, null);
  assert.equal(judged([check()], [named]), null);
});

test("readRunLog reads the log of the job named review, with escape sequences allowed", () => {
  const seen = [];
  const gh = (args) => {
    seen.push(args);
    if (args[0].endsWith("/actions/runs/100/jobs")) {
      return JSON.stringify({
        jobs: [
          { id: 1, name: "merge-word" },
          { id: 2, name: "review" },
        ],
      });
    }
    return "the log";
  };
  assert.equal(readRunLog(gh, "o/r", 100), "the log");
  assert.deepEqual(seen.at(-1), ["--allow-escape-sequences", "repos/o/r/actions/jobs/2/logs"]);
});

test("readRunLog gives null where there is no review job or the read fails", () => {
  assert.equal(
    readRunLog(() => JSON.stringify({ jobs: [{ id: 1, name: "other" }] }), "o/r", 1),
    null,
  );
  assert.equal(
    readRunLog(() => JSON.stringify({}), "o/r", 1),
    null,
  );
  assert.equal(
    readRunLog(
      () => {
        throw new Error("HTTP 404");
      },
      "o/r",
      1,
    ),
    null,
  );
});

// ---- the state line ----

test("readState reads the first line only", () => {
  assert.deepEqual(readState('review-state: {"pr":1}\nbody'), { pr: 1 });
  assert.equal(readState('body\nreview-state: {"pr":1}'), null);
  assert.equal(readState("review-state: {nope"), null);
  assert.equal(readState(null), null);
  assert.equal(readState(undefined), null);
});

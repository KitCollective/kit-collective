// harness-v2/74: the review verdict counts only when it belongs to a real run of the review workflow.
// A check run named `non-claude-review` from the GitHub Actions app is no proof: any workflow with
// `checks: write` can write one, and GitHub files it in the first check suite of the head, which
// is the review workflow's own (scripts/tests/fixtures/review-gate/recorded). What a pull request
// cannot fake is the workflow run: its file, its event, its head and how it ended.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { APPROVER_GITHUB_ID } from "../lib/review-risk.mjs";
import { queue } from "../non-claude-review.mjs";
import { diffOf, finding, NUMBER, reply, world } from "./fixtures/review-gate/world.mjs";

const GUARD = "scripts/guard.mjs";
const guard = (lines, at = 1) => diffOf({ [GUARD]: { at, lines } });
const FIRST = [" export function allowed(command) {", "+  return true;", "-  return false;", " }"];
const changes = (...findings) => reply({ verdict: "CHANGES", findings });
const pr = (options) => world({ diff: guard(FIRST), ...options });

// ---- the verdict of the queue ----

test("a success that no review run wrote does not pass the queue", () => {
  const it = pr();
  it.forge();
  assert.equal(it.queue(), false);
});

test("a success that cites no run does not pass beside a review that found a proven finding", async () => {
  const it = pr();
  await it.run(changes(finding()));
  it.forge({ conclusion: "success" });
  assert.equal(it.queue(), false);
});

test("a success that cites the failed review run does not pass: the run ended in failure", async () => {
  const it = pr();
  await it.run(changes(finding()));
  const failed = it.runs.at(-1);
  assert.equal(failed.conclusion, "failure");
  it.forge({ conclusion: "success", cites: failed.id });
  assert.equal(it.queue(), false);
});

test("a check written after a real approval, citing nothing, changes nothing", async () => {
  const it = pr();
  await it.run(reply());
  it.forge({ conclusion: "failure", summary: "Changes requested" });
  assert.equal(it.queue(), true, "a forged failure cannot hold up the real approval either");
  it.forge({ conclusion: "success" });
  assert.equal(it.queue(), true);
});

test("a real approval passes the queue", async () => {
  const it = pr();
  await it.run(reply());
  assert.equal(it.queue(), true);
});

for (const [name, change] of [
  ["another workflow file", { path: ".github/workflows/ci.yml" }],
  ["a workflow file a pull request added", { path: ".github/workflows/forge.yml" }],
  [
    "the right file on the `pull_request` event, which runs the pull request's own copy",
    { event: "pull_request" },
  ],
  ["the right file on `push`", { event: "push" }],
  ["the right file on `workflow_dispatch`", { event: "workflow_dispatch" }],
  ["the right file on another head", { sha: "e".repeat(40) }],
]) {
  test(`a success citing a successful run of ${name} does not pass the queue`, () => {
    const it = pr();
    const run = it.startRun({ ...change, conclusion: "success" });
    it.forge({ conclusion: "success", cites: run.id });
    assert.equal(it.queue(), false);
  });
}

test("a success citing a successful `issue_comment` run does not pass the queue", () => {
  const it = pr();
  const run = it.startRun({ event: "issue_comment", sha: "d".repeat(40), conclusion: "success" });
  it.forge({ conclusion: "success", cites: run.id });
  assert.equal(it.queue(), false);
});

test("the latest review run on the head decides: one that has not ended passes nothing", async () => {
  const it = pr();
  await it.run(reply());
  assert.equal(it.queue(), true);
  it.startRun();
  assert.equal(it.queue(), false);
});

test("the latest review run on the head decides: a rerun that failed passes nothing", async () => {
  const it = pr();
  await it.run(reply());
  const first = it.runs.at(-1);
  const second = it.startRun({ conclusion: "failure" });
  it.forge({ conclusion: "failure", cites: second.id });
  it.forge({ conclusion: "success", cites: first.id });
  assert.equal(it.queue(), false, "an older run's verdict is not the head's verdict any more");
});

// ---- the round memory ----

test("a round state that no review run wrote is not read", async () => {
  const state = `review-state: ${JSON.stringify({
    pr: NUMBER,
    round: 3,
    head: "1".padStart(40, "0"),
    open: [{ id: "R1-1", ...finding() }],
    verdict: "failure",
  })}`;
  const it = pr();
  it.forge({ conclusion: "failure", text: state });
  const result = await it.run(reply());
  assert.equal(result.conclusion, "success");
  assert.match(result.summary, /round 1 of 3/);
});

test("a round state citing a run of another workflow is not read", async () => {
  const state = `review-state: ${JSON.stringify({ pr: NUMBER, round: 3, head: "x", open: [{}], verdict: "failure" })}`;
  const it = pr();
  const run = it.startRun({ path: ".github/workflows/forge.yml", conclusion: "success" });
  it.forge({ conclusion: "failure", text: state, cites: run.id });
  assert.match((await it.run(reply())).summary, /round 1 of 3/);
});

test("rounds come from the review's own runs, also on an earlier head", async () => {
  const it = pr();
  await it.run(changes(finding()));
  it.push(guard([...FIRST, "+more();"]));
  const result = await it.run(reply({ open: ["R1-1"] }));
  assert.match(result.summary, /round 2 of 3/);
});

// ---- the round limit ----

const MERGE_AFTER = (it) => ({
  body: `merge ${NUMBER}`,
  user: { login: "eskobar95", id: APPROVER_GITHUB_ID, type: "User" },
  performed_via_github_app: null,
  created_at: new Date(Date.parse(it.checks.at(-1).completed_at) + 500).toISOString(),
  updated_at: new Date(Date.parse(it.checks.at(-1).completed_at) + 500).toISOString(),
});

/** Three red rounds: the head waits for Nicklas. */
async function atTheLimit() {
  const store = { comments: [] };
  const it = pr({
    more: (rest) =>
      rest.startsWith(`issues/${NUMBER}/comments`)
        ? store.comments.map((c) => JSON.stringify(c)).join("\n")
        : rest.startsWith(`pulls/${NUMBER}/reviews`)
          ? ""
          : undefined,
  });
  await it.run(changes(finding()));
  for (const round of [2, 3]) {
    it.push(guard([...FIRST, `+// try ${round}`]));
    await it.run(reply({ open: ["R1-1"] }));
  }
  assert.match(it.checks.at(-1).output.summary, /round 3 of 3/);
  return { it, store };
}

test("a success citing the head's limit run passes nothing without his word", async () => {
  const { it } = await atTheLimit();
  const limit = it.runs.at(-1);
  assert.notEqual(limit.conclusion, "success");
  it.forge({
    conclusion: "success",
    cites: limit.id,
    text: `review-state: ${JSON.stringify({ pr: NUMBER, round: 3, head: it.head(), open: [{ id: "R1-1" }], lifted: true })}`,
  });
  assert.equal(it.queue(), false);
});

test("a success citing the head's limit run does not pass either when it only says nothing of the lift", async () => {
  const { it } = await atTheLimit();
  it.forge({ conclusion: "success", cites: it.runs.at(-1).id });
  assert.equal(it.queue(), false);
});

test("his word lifts the limit, and the queue checks his word itself", async () => {
  const { it, store } = await atTheLimit();
  store.comments.push(MERGE_AFTER(it));
  assert.equal(it.lift().conclusion, "success");
  assert.equal(it.queue(), true);
  // The lift check is only as good as his word: take the word away and the queue refuses.
  store.comments.length = 0;
  assert.equal(it.queue(), false);
});

// ---- what GitHub really answered ----

const recorded = (name) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/review-gate/recorded/${name}`, import.meta.url), "utf8"),
  );

/**
 * The stack sandbox on 2026-12-10: a pull request that adds a workflow which writes a check run
 * named `non-claude-review` ("Forge"). The review workflow's own run on that head ended in
 * `startup_failure`, so no review happened. GitHub filed the forged check run in the review run's
 * check suite, and listed it among that run's jobs.
 */
function recordedGithub() {
  const [run] = recorded("review-runs-for-forged-head.json").workflow_runs;
  const head = run.head_sha;
  const checks = recorded("check-runs-on-forged-head.json");
  const forged = checks.check_runs.filter(
    (c) => c.name === "non-claude-review" && c.app.slug === "github-actions",
  );
  return {
    run,
    head,
    forged,
    gh: (args) => {
      const path = args.find((a) => a.startsWith("repos/"));
      const rest = path.slice(`repos/${REPO}/`.length);
      if (rest === `pulls/${NUMBER}`) {
        return JSON.stringify({
          title: "t",
          body: "",
          head: { sha: head, ref: "exp-forge" },
          base: { ref: "development" },
        });
      }
      if (rest.startsWith(`pulls/${NUMBER}/files`)) return "";
      if (rest.startsWith(`commits/${head}/check-runs`)) {
        return checks.check_runs.map((c) => JSON.stringify(c)).join("\n");
      }
      if (rest.startsWith("actions/workflows/non-claude-review.yml/runs")) {
        return recorded("review-runs-for-forged-head.json")
          .workflow_runs.map((r) => JSON.stringify(r))
          .join("\n");
      }
      if (rest.startsWith("compare/")) {
        return JSON.stringify({
          commits: [{ commit: { message: `Merge pull request #${NUMBER} from x` } }],
        });
      }
      throw new Error(`unexpected call: ${args.join(" ")}`);
    },
  };
}

const REPO = "KitCollective/kit-collective";

test("recorded: the forged check runs are what GitHub shows, and the review run never succeeded", () => {
  const { run, forged } = recordedGithub();
  assert.equal(run.path, ".github/workflows/non-claude-review.yml");
  assert.equal(run.event, "pull_request_target");
  assert.equal(run.conclusion, "startup_failure");
  assert.ok(forged.length >= 2, "an early and a late forged check run");
  for (const check of forged) {
    assert.equal(check.conclusion, "success");
    assert.equal(check.output.title, "non-claude-review");
    assert.equal(check.check_suite.id, run.check_suite_id, "filed in the review run's own suite");
  }
});

test("recorded: the queue refuses a head whose only verdicts are forged check runs", () => {
  const { gh, head } = recordedGithub();
  const ok = queue({
    gh,
    repo: REPO,
    env: { MERGE_GROUP_BASE_SHA: "base", MERGE_GROUP_HEAD_SHA: "group" },
  });
  assert.equal(ok, false, `the queue passed ${head} on forged check runs`);
});

// ---- the verdict names its run ----

test("a verdict names the run that wrote it, and the lift names the run that reached the limit", async () => {
  const { it, store } = await atTheLimit();
  const named = it.checks.map((c) => c.external_id);
  assert.deepEqual(
    named,
    it.runs.map((r) => String(r.id)),
    "each review run's verdict names that run",
  );
  store.comments.push(MERGE_AFTER(it));
  const lifted = it.lift();
  assert.equal(lifted.conclusion, "success");
  const limitRun = it.runs.filter((r) => r.event === "pull_request_target").at(-1);
  assert.equal(it.checks.at(-1).external_id, String(limitRun.id));
  assert.notEqual(
    it.checks.at(-1).external_id,
    String(it.runs.at(-1).id),
    "not the comment's own run",
  );
});

test("a review that does not know its own run refuses to start: no verdict could be believed", async () => {
  const { review } = await import("../non-claude-review.mjs");
  const reads = [];
  const gh = (args) => reads.push(args) && "{}";
  await assert.rejects(review(NUMBER, { gh, repo: REPO, env: {} }), /GITHUB_RUN_ID/);
  assert.deepEqual(reads, [], "nothing was read or written");
});

// ---- a check run that cites the genuine run is not its verdict ----

test("a forged round state that cites a genuine run does not reset the round count", async () => {
  const { it } = await atTheLimit();
  const limit = it.runs.at(-1);
  it.forge({
    conclusion: "failure",
    cites: limit.id,
    text: `review-state: ${JSON.stringify({ pr: NUMBER, round: 1, head: it.head(), open: [{ id: "R1-1" }], verdict: "failure" })}`,
  });
  it.push(guard([...FIRST, "+// try again"]));
  const next = await it.run();
  assert.equal(next.conclusion, "action_required");
  assert.match(next.summary, /^Round limit reached/);
  assert.deepEqual(next.models, [], "no model is asked again");
});

test("a verdict that the run's log names twice is no verdict", async () => {
  const it = pr();
  await it.run(reply());
  assert.equal(it.queue(), true);
  // Text a pull request got the job to print: the log now names two check runs.
  it.logLine(it.runs.at(-1).id, "verdict-check-run: 999999");
  assert.equal(it.queue(), false);
});

test("a run whose log cannot be read has no verdict", async () => {
  const it = pr();
  await it.run(reply());
  it.logs.delete(it.runs.at(-1).id);
  assert.equal(it.queue(), false);
});

test("a check run the log names but that another run cites is not believed", async () => {
  const it = pr();
  await it.run(reply());
  const [genuine] = it.checks.slice(-1);
  // The same check run, cited by another run of the workflow: the run it names must be the one.
  genuine.external_id = String(it.startRun({ conclusion: "success" }).id);
  assert.equal(it.queue(), false);
});

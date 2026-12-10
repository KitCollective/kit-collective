// harness-v2/72: the sweep that puts a green pull request with no attention trigger in the merge
// queue. GitHub is a fake at the `gh api` seam: every read and every write the script makes goes
// through it, so a test sees exactly which calls were made.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { sweep } from "../auto-enqueue.mjs";

const REPO = "KitCollective/kit-collective";
const REQUIRED = ["test", "non-claude-review"];
const NOW = new Date("2026-12-10T12:00:00Z");

/** A pull request GitHub knows, with everything the sweep reads about it. */
function pull(number, change = {}) {
  const head = String(number).padStart(40, "a");
  return {
    number,
    id: `PR_${number}`,
    state: "OPEN",
    isDraft: false,
    baseRefName: "development",
    headRefOid: head,
    mergeStateStatus: "CLEAN",
    isInMergeQueue: false,
    mergeCommit: null,
    body: "What changed.\n\nRisk: low\n",
    labels: [],
    reviews: [],
    files: ["scripts/tests/some.test.mjs"],
    runs: [
      { name: "test", conclusion: "success", at: "2026-12-10T10:00:00Z" },
      verdict("success", "Approved, round 1 of 3 (z-ai/glm-5.3-flash)", 1),
    ],
    reviewRuns: [{ id: 9001, conclusion: "success", at: "2026-12-10T10:05:00Z" }],
    ...change,
  };
}

/** The check run the review script writes on a head. */
function verdict(conclusion, summary, round, at = "2026-12-10T10:05:00Z", cites = 9001) {
  return {
    name: "non-claude-review",
    conclusion,
    at,
    cites,
    title: "non-claude-review",
    summary,
    text: `review-state: ${JSON.stringify({ pr: 0, round })}`,
  };
}

/** GitHub with some pull requests. Every call is recorded; writes change what later reads see. */
function github(pulls, options = {}) {
  const calls = [];
  const writes = [];
  const byNumber = new Map(pulls.map((p) => [p.number, p]));
  const { labelled = [], rules = REQUIRED, enqueueError, mergedToday = 0 } = options;
  const known = new Map(labelled.map((p) => [p.number, p]));
  for (const p of labelled) byNumber.set(p.number, p);

  const variables = (args) => {
    const vars = {};
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] === "-f" || args[i] === "-F") {
        const [key, ...rest] = args[i + 1].split("=");
        const value = rest.join("=");
        // gh -F turns a string that looks like a number into a number: a hash may not travel so.
        if (args[i] === "-F" && /^\d+$/.test(value) && key !== "number") {
          throw new Error(`variable ${key} would be read as a number`);
        }
        if (key === "number" && args[i] !== "-F")
          throw new Error("an Int variable must be sent with -F");
        vars[key] = key === "number" ? Number(value) : value;
      }
    }
    return vars;
  };

  const gh = (args, input) => {
    calls.push({ args, input });
    const path = args.find((a) => a.startsWith("repos/") || a.startsWith("search/"));
    if (args[0] === "graphql") {
      const query = args.find((a) => a.startsWith("query="));
      const vars = variables(args);
      if (query.includes("enqueuePullRequest")) {
        const p = [...byNumber.values()].find((x) => x.id === vars.id);
        writes.push({ kind: "enqueue", number: p.number, expectedHeadOid: vars.oid });
        if (enqueueError) throw new Error(enqueueError);
        if (vars.oid !== p.headRefOid) throw new Error("Head branch was modified");
        p.isInMergeQueue = true;
        return JSON.stringify({
          data: { enqueuePullRequest: { mergeQueueEntry: { position: 1 } } },
        });
      }
      const p = byNumber.get(vars.number);
      return JSON.stringify({
        data: {
          repository: {
            pullRequest: {
              id: p.id,
              state: p.state,
              isDraft: p.isDraft,
              baseRefName: p.baseRefName,
              headRefOid: p.headRefOid,
              mergeStateStatus: p.mergeStateStatus,
              isInMergeQueue: p.isInMergeQueue,
              mergeCommit: p.mergeCommit,
              body: p.body,
              labels: { nodes: p.labels.map((name) => ({ name })) },
              reviews: {
                nodes: p.reviews.map((r) => ({ state: r.state, author: { login: r.user } })),
              },
            },
          },
        },
      });
    }
    const rest = path.startsWith("repos/") ? path.slice(`repos/${REPO}/`.length) : path;
    const post = args.includes("POST");
    const workflowRuns = /^actions\/workflows\/non-claude-review\.yml\/runs\?.*head_sha=(\w+)/.exec(
      rest,
    );
    if (workflowRuns) {
      const p = [...byNumber.values()].find((x) => x.headRefOid === workflowRuns[1]);
      return (p?.reviewRuns ?? [])
        .map((r) =>
          JSON.stringify({
            id: r.id ?? 9001,
            path: r.path ?? ".github/workflows/non-claude-review.yml",
            conclusion: r.conclusion,
            created_at: r.at,
            event: r.event ?? "pull_request_target",
            head_sha: r.head_sha ?? workflowRuns[1],
          }),
        )
        .join("\n");
    }
    // The log of a review run names the check run the script wrote: by default the first check
    // run that cites the run, unless the test says (`names`, a position in the pull request's runs).
    const jobsAt = /^actions\/runs\/(\d+)\/jobs/.exec(rest);
    if (jobsAt) {
      return JSON.stringify({ jobs: [{ id: Number(jobsAt[1]) + 1, name: "review" }] });
    }
    const logAt = /^actions\/jobs\/(\d+)\/logs/.exec(rest);
    if (logAt) {
      if (!args.includes("--allow-escape-sequences")) throw new Error("escape sequences refused");
      const runId = Number(logAt[1]) - 1;
      const p = [...byNumber.values()].find((x) =>
        x.reviewRuns?.some((r) => (r.id ?? 9001) === runId),
      );
      const run = p.reviewRuns.find((r) => (r.id ?? 9001) === runId);
      const at =
        run.names ?? p.runs.findIndex((r) => r.name === "non-claude-review" && r.cites === runId);
      return at === undefined || at < 0
        ? "2026-12-10T10:05:00.0000000Z nothing printed here\n"
        : `2026-12-10T10:05:00.0000000Z verdict-check-run: ${at + 1}\n`;
    }
    if (rest.startsWith("rules/branches/development")) {
      return rules.join("\n");
    }
    if (rest.startsWith("pulls?")) {
      return pulls
        .filter((p) => p.state === "OPEN")
        .map((p) => p.number)
        .join("\n");
    }
    const filesAt = /^pulls\/(\d+)\/files/.exec(rest);
    if (filesAt) {
      return byNumber
        .get(Number(filesAt[1]))
        .files.map((f) => (f.includes("\t") ? f : `${f}\t`))
        .join("\n");
    }
    const runsAt = /^commits\/(\w+)\/check-runs/.exec(rest);
    if (runsAt) {
      const p = [...byNumber.values()].find(
        (x) => x.headRefOid === runsAt[1] || x.mergeCommit?.oid === runsAt[1],
      );
      return (p.mergeCommit?.oid === runsAt[1] ? (p.mergeRuns ?? []) : p.runs)
        .map((r, id) =>
          JSON.stringify({
            id: id + 1,
            name: r.name,
            conclusion: r.conclusion,
            completed_at: r.at,
            app: { slug: "github-actions" },
            external_id: r.cites == null ? "" : String(r.cites),
            output: { title: r.title ?? r.name, summary: r.summary ?? "", text: r.text ?? "" },
          }),
        )
        .join("\n");
    }
    if (rest.startsWith("search/issues") || path.startsWith("search/issues")) {
      const q = decodeURIComponent(path);
      const paginated = args.includes("--paginate");
      if (q.includes("merged:")) {
        // gh applies --jq per page and prints a line for each: one page for each pull request here.
        return paginated
          ? Array(Math.max(mergedToday, 1)).fill(mergedToday).join("\n")
          : String(mergedToday);
      }
      const perPage = Number(/per_page=(\d+)/.exec(q)?.[1] ?? 30);
      const numbers = [...known.keys()];
      return (paginated ? numbers : numbers.slice(0, perPage)).join("\n");
    }
    const labelAt = /^issues\/(\d+)\/labels/.exec(rest);
    if (labelAt && post) {
      writes.push({ kind: "label", number: Number(labelAt[1]), input });
      return "[]";
    }
    const commentAt = /^issues\/(\d+)\/comments/.exec(rest);
    if (commentAt && post) {
      writes.push({ kind: "comment", number: Number(commentAt[1]), body: JSON.parse(input).body });
      return "{}";
    }
    throw new Error(`unexpected call: ${args.join(" ")}`);
  };
  return { gh, calls, writes };
}

const options = (gh, change = {}) => ({
  gh,
  repo: REPO,
  env: { AUTO_ENQUEUE: "true" },
  now: () => NOW,
  ...change,
});

test("a green pull request with no attention trigger is enqueued once, on its head, with a comment", async () => {
  const p = pull(750);
  const { gh, writes } = github([p]);
  const results = await sweep(options(gh));
  assert.deepEqual(results, [
    { number: 750, code: "ok", reason: "all conditions hold", enqueued: true },
  ]);
  const enqueue = writes.filter((w) => w.kind === "enqueue");
  assert.equal(enqueue.length, 1);
  assert.equal(enqueue[0].expectedHeadOid, p.headRefOid);
  const comment = writes.find((w) => w.kind === "comment");
  assert.match(comment.body, new RegExp(p.headRefOid));
  assert.match(comment.body, /test, non-claude-review/);
  assert.match(comment.body, /Approved, round 1 of 3/);
  assert.ok(writes.some((w) => w.kind === "label" && w.input.includes("auto-enqueued")));
});

test("the next sweep finds it in the queue and does not enqueue it again", async () => {
  const { gh, writes } = github([pull(750)]);
  await sweep(options(gh));
  const again = await sweep(options(gh));
  assert.equal(again[0].code, "already-queued");
  assert.equal(writes.filter((w) => w.kind === "enqueue").length, 1);
});

test("with AUTO_ENQUEUE not on, nothing is read as a decision and nothing is written", async () => {
  const { gh, writes, calls } = github([pull(750)]);
  for (const env of [
    {},
    { AUTO_ENQUEUE: "false" },
    { AUTO_ENQUEUE: "TRUE " },
    { AUTO_ENQUEUE: "1" },
  ]) {
    const results = await sweep(options(gh, { env }));
    assert.deepEqual(
      results.map((r) => [r.code, r.enqueued]),
      [["switch-off", false]],
    );
  }
  assert.deepEqual(writes, []);
  assert.ok(
    calls.every((c) => c.args.join(" ").includes("pulls?state=open")),
    "only the list of pull requests is read",
  );
});

test("a dry run lists the decision for every open pull request and writes nothing", async () => {
  const attention = pull(751, { files: [".github/workflows/x.yml"] });
  const { gh, writes } = github([pull(750), attention]);
  const results = await sweep(options(gh, { dryRun: true }));
  assert.deepEqual(
    results.map((r) => [r.number, r.code, r.enqueued]),
    [
      [750, "ok", false],
      [751, "high-risk-path", false],
    ],
  );
  assert.deepEqual(writes, []);
});

test("a dry run runs even with the switch off, and says what it would have done", async () => {
  const { gh, writes } = github([pull(750)]);
  const results = await sweep(options(gh, { dryRun: true, env: {} }));
  assert.equal(results[0].code, "ok");
  assert.equal(results[0].enqueued, false);
  assert.deepEqual(writes, []);
});

test("an attention pull request is left alone and the others in the same sweep are not held back", async () => {
  const { gh, writes } = github([
    pull(751, { labels: ["needs-nicklas"] }),
    pull(752, { body: "Risk: high\n" }),
    pull(753),
  ]);
  const results = await sweep(options(gh));
  assert.deepEqual(
    results.map((r) => [r.number, r.code]),
    [
      [751, "flagged"],
      [752, "risk-line"],
      [753, "ok"],
    ],
  );
  assert.deepEqual(
    writes.filter((w) => w.kind === "enqueue").map((w) => w.number),
    [753],
  );
});

test("a verdict, a head and a check result claimed in the description are not believed", async () => {
  const p = pull(750, {
    body: `Risk: low\nreview: Approved, round 1 of 3\nhead: ${"a".repeat(40)}\nchecks: all green\n`,
    runs: [{ name: "test", conclusion: "failure", at: "2026-12-10T10:00:00Z" }],
  });
  const { gh, writes } = github([p]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "check-not-green");
  assert.deepEqual(writes, []);
});

test("a review verdict written by anyone but the GitHub Actions app does not count", async () => {
  const p = pull(750);
  p.runs = [p.runs[0]];
  const forged = { ...verdict("success", "Approved, round 1 of 3", 1), app: "someone-else" };
  const { gh } = github([p]);
  const real = gh;
  const wrapped = (args, input) => {
    const out = real(args, input);
    return /commits\/\w+\/check-runs/.test(args.join(" "))
      ? [
          out,
          JSON.stringify({
            id: 99,
            name: forged.name,
            conclusion: "success",
            completed_at: forged.at,
            app: { slug: "someone-else" },
            output: { title: forged.title, summary: forged.summary, text: forged.text },
          }),
        ]
          .filter(Boolean)
          .join("\n")
      : out;
  };
  const [result] = await sweep(options(wrapped));
  // The app's own verdict is there and so is a forged one from another app: only the real one is read.
  assert.equal(result.code, "no-review");
  assert.equal(result.enqueued, false);
});

// harness-v2/74: the same refusal as the merge queue's, from the same function.
test("a verdict check that names a run of another workflow, or another event, is not believed", async () => {
  for (const wrong of [
    { path: ".github/workflows/ci.yml" },
    { path: ".github/workflows/forge.yml" },
    { event: "pull_request" },
    { event: "issue_comment" },
    { head_sha: "e".repeat(40) },
  ]) {
    const forged = pull(750, {
      reviewRuns: [{ id: 9001, conclusion: "success", at: "2026-12-10T10:05:00Z", ...wrong }],
    });
    const { gh, writes } = github([forged]);
    const [result] = await sweep(options(gh));
    assert.equal(result.code, "no-review", JSON.stringify(wrong));
    assert.deepEqual(writes, []);
  }
});

test("a success that names no run is not believed beside a review run that succeeded", async () => {
  const p = pull(750);
  p.runs = [
    p.runs[0],
    verdict("success", "Approved, round 1 of 3", 1, "2026-12-10T10:05:00Z", null),
  ];
  const [result] = await sweep(options(github([p]).gh));
  assert.equal(result.code, "no-review");
});

test("a head that moved after it was read is not enqueued and nothing is claimed about it", async () => {
  const p = pull(750);
  const { gh, writes } = github([p]);
  const moving = (args, input) => {
    if (args[0] === "graphql" && args.some((a) => a.includes("enqueuePullRequest"))) {
      p.headRefOid = "b".repeat(40);
    }
    return gh(args, input);
  };
  const [result] = await sweep(options(moving));
  assert.equal(result.enqueued, false);
  assert.equal(result.code, "enqueue-failed");
  assert.match(result.reason, /Head branch was modified/);
  assert.equal(writes.filter((w) => w.kind === "label" || w.kind === "comment").length, 0);
});

test("a token that may not enqueue is reported, not worked around", async () => {
  const { gh, writes } = github([pull(750), pull(751)], {
    enqueueError: "Resource not accessible by integration",
  });
  const results = await sweep(options(gh));
  assert.deepEqual(
    results.map((r) => [r.code, r.enqueued]),
    [
      ["enqueue-failed", false],
      ["enqueue-failed", false],
    ],
  );
  assert.match(results[0].reason, /Resource not accessible by integration/);
  assert.equal(writes.filter((w) => w.kind === "label" || w.kind === "comment").length, 0);
});

test("the list of required checks is read from the ruleset, and with none nothing is queued", async () => {
  const { gh, writes } = github([pull(750)], { rules: [] });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "no-required-checks");
  assert.deepEqual(writes, []);
});

test("the daily ceiling counts merges made today and stops at it", async () => {
  const { gh, writes, calls } = github([pull(750)], { mergedToday: 100 });
  const [result] = await sweep(
    options(gh, { env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "100" } }),
  );
  assert.equal(result.code, "ceiling");
  assert.deepEqual(writes, []);
  assert.ok(
    calls.some((c) => decodeURIComponent(c.args.join(" ")).includes("merged:>=2026-12-10")),
    "the count is of today's merges",
  );
  const below = github([pull(750)], { mergedToday: 99 });
  const [ok] = await sweep(
    options(below.gh, { env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "100" } }),
  );
  assert.equal(ok.code, "ok");
});

test("a head that is all digits is sent as a string, and the number as a number", async () => {
  const p = pull(750, { headRefOid: "1".repeat(40) });
  const { gh, writes } = github([p]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "ok");
  assert.equal(writes.find((w) => w.kind === "enqueue").expectedHeadOid, "1".repeat(40));
});

test("the verdict is the review script's own run, not the workflow job of the same name that skipped", async () => {
  const p = pull(750);
  p.runs.push({
    name: "non-claude-review",
    conclusion: "skipped",
    at: "2026-12-10T10:30:00Z",
    title: "",
  });
  const { gh } = github([p]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "ok");
});

test("a required check that runs again and has not finished is not green", async () => {
  const p = pull(750);
  p.runs.push({ name: "test", conclusion: null, at: null });
  const { gh } = github([p]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "check-not-green");
});

test("a pull request renamed out of a high-risk path is attention", async () => {
  const { gh, writes } = github([pull(750, { files: ["docs/moved.md\tWORKFLOW.md"] })]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "high-risk-path");
  assert.deepEqual(writes, []);
});

test("what is enqueued in one sweep counts against the ceiling of the same sweep", async () => {
  const { gh, writes } = github([pull(750), pull(751)]);
  const results = await sweep(
    options(gh, { env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "1" } }),
  );
  assert.deepEqual(
    results.map((r) => [r.number, r.code]),
    [
      [750, "ok"],
      [751, "ceiling"],
    ],
  );
  assert.equal(writes.filter((w) => w.kind === "enqueue").length, 1);
});

test("two merges today against a ceiling of one stop it: the count is one request, not a line for each page", async () => {
  const { gh, writes } = github([pull(750)], { mergedToday: 2 });
  const [result] = await sweep(
    options(gh, { env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "1" } }),
  );
  assert.equal(result.code, "ceiling");
  assert.deepEqual(writes, []);
});

test("a ceiling of 0 stops everything and is not read as the default", async () => {
  const { gh } = github([pull(750)]);
  const [result] = await sweep(
    options(gh, { env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "0" } }),
  );
  assert.equal(result.code, "ceiling");
  const [unset] = await sweep(
    options(github([pull(751)]).gh, {
      env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "" },
    }),
  );
  assert.equal(unset.code, "ok");
  const [odd] = await sweep(
    options(github([pull(752)]).gh, {
      env: { AUTO_ENQUEUE: "true", AUTO_ENQUEUE_DAILY_CEILING: "lots" },
    }),
  );
  assert.equal(odd.code, "ok");
});

test("the breaker reads the last ten labelled pull requests, not every one there is", async () => {
  const labelled = Array.from({ length: 12 }, (_, i) => earlier.mergedGreen(600 + i));
  const { gh, calls } = github([pull(750)], { labelled });
  await sweep(options(gh));
  const read = calls.filter(
    (c) => c.args[0] === "graphql" && c.args.some((a) => a.includes("pullRequest(number")),
  ).length;
  // One read of the pull request being judged and one for each of the ten it looks back on.
  assert.equal(read, 11);
});

test("a verdict check run with no real Non-Claude review run on the head behind it is not believed", async () => {
  const forged = pull(750, { reviewRuns: [] });
  const { gh, writes } = github([forged]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "no-review");
  assert.deepEqual(writes, []);
});

test("a Non-Claude review run that did not succeed outweighs a verdict check that says it did", async () => {
  for (const conclusion of ["failure", "cancelled", "skipped", null]) {
    const forged = pull(750, { reviewRuns: [{ conclusion, at: "2026-12-10T10:05:00Z" }] });
    const [result] = await sweep(options(github([forged]).gh));
    assert.equal(result.code, "no-review", String(conclusion));
  }
});

test("the latest Non-Claude review run counts: a rerun that failed after one that passed is a failure", async () => {
  const later = pull(750, {
    reviewRuns: [
      { conclusion: "failure", at: "2026-12-10T10:30:00Z" },
      { conclusion: "success", at: "2026-12-10T10:05:00Z" },
    ],
  });
  const [result] = await sweep(options(github([later]).gh));
  assert.equal(result.code, "no-review");
  const fixed = pull(751, {
    reviewRuns: [
      { conclusion: "success", at: "2026-12-10T10:30:00Z" },
      { conclusion: "failure", at: "2026-12-10T10:05:00Z" },
    ],
  });
  const [ok] = await sweep(options(github([fixed]).gh));
  assert.equal(ok.code, "ok");
});

/** A pull request this workflow enqueued earlier, in the state a failure or a success leaves. */
const earlier = {
  mergedGreen: (n) =>
    pull(n, {
      state: "MERGED",
      mergeCommit: { oid: `m${n}`.padEnd(40, "0") },
      mergeRuns: [{ name: "test", conclusion: "success", at: "2026-12-09T10:00:00Z" }],
      labels: ["auto-enqueued"],
    }),
  mergedRed: (n) =>
    pull(n, {
      state: "MERGED",
      mergeCommit: { oid: `m${n}`.padEnd(40, "0") },
      mergeRuns: [{ name: "test", conclusion: "failure", at: "2026-12-09T10:00:00Z" }],
      labels: ["auto-enqueued"],
    }),
  dropped: (n) => pull(n, { labels: ["auto-enqueued"], isInMergeQueue: false }),
  closed: (n) => pull(n, { state: "CLOSED", labels: ["auto-enqueued"] }),
  mergedUnreported: (n) =>
    pull(n, {
      state: "MERGED",
      mergeCommit: { oid: `m${n}`.padEnd(40, "0") },
      mergeRuns: [],
      labels: ["auto-enqueued"],
    }),
  queued: (n) => pull(n, { labels: ["auto-enqueued"], isInMergeQueue: true }),
};

test("three failures in a row open the breaker: a red merge commit, a dropped enqueue and a closed pull request", async () => {
  const labelled = [earlier.mergedRed(601), earlier.dropped(602), earlier.closed(603)];
  const { gh, writes } = github([pull(750)], { labelled });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "breaker");
  assert.deepEqual(writes, []);
});

test("a success among the last three keeps the breaker closed", async () => {
  const labelled = [earlier.mergedRed(601), earlier.mergedGreen(602), earlier.closed(603)];
  const { gh } = github([pull(750)], { labelled });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "ok");
});

test("a pull request still in the queue is not yet a failure and not yet a success", async () => {
  const labelled = [
    earlier.queued(601),
    earlier.mergedRed(602),
    earlier.mergedRed(603),
    earlier.mergedRed(604),
  ];
  const { gh } = github([pull(750)], { labelled });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "breaker");
});

test("a pull request in the queue is neither: two failures behind it do not open the breaker", async () => {
  const labelled = [earlier.queued(601), earlier.mergedRed(602), earlier.mergedRed(603)];
  const { gh } = github([pull(750)], { labelled });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "ok");
});

test("a merge commit whose checks have not reported yet is neither a success nor a failure", async () => {
  const labelled = [
    earlier.mergedUnreported(601),
    earlier.mergedRed(602),
    earlier.mergedRed(603),
    earlier.mergedRed(604),
  ];
  const { gh } = github([pull(750)], { labelled });
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "breaker");
  const two = github([pull(750)], {
    labelled: [earlier.mergedUnreported(601), earlier.mergedRed(602), earlier.mergedRed(603)],
  });
  const [open] = await sweep(options(two.gh));
  assert.equal(open.code, "ok");
});

test("the latest verdict by time counts, not the one listed last", async () => {
  const p = pull(750);
  p.runs = [
    p.runs[0],
    verdict("success", "Approved, round 2 of 3 (z-ai/glm-5.3-flash)", 2, "2026-12-10T11:00:00Z"),
    verdict(
      "failure",
      "Changes requested: 1 proven finding, round 1 of 3",
      1,
      "2026-12-10T09:00:00Z",
    ),
  ];
  const { gh } = github([p]);
  const [result] = await sweep(options(gh));
  assert.equal(result.code, "ok");
  const stale = pull(751);
  stale.runs = [
    stale.runs[0],
    verdict(
      "failure",
      "Changes requested: 1 proven finding, round 2 of 3",
      2,
      "2026-12-10T11:00:00Z",
    ),
    verdict("success", "Approved, round 1 of 3 (z-ai/glm-5.3-flash)", 1, "2026-12-10T09:00:00Z"),
  ];
  const later = github([stale]);
  const [refusal] = await sweep(options(later.gh));
  assert.equal(refusal.code, "no-review");
});

// harness-v2/74: the verdict is the check run the review run's own log names. A later check run
// that cites the same run and says "Approved" is only a check run: it cannot erase a High risk
// verdict, whatever order GitHub lists them in.
test("a forged check run that cites the review run cannot erase its High risk verdict", async () => {
  const forged = verdict("success", "Approved, round 1 of 3", 1, "2026-12-10T10:09:00Z");
  const real = verdict("success", "High risk. Approved, round 1 of 3 (z-ai/glm-5.3-flash)", 1);
  const test_ = { name: "test", conclusion: "success", at: "2026-12-10T10:00:00Z" };
  for (const runs of [
    [test_, real, forged],
    [test_, forged, real],
  ]) {
    const p = pull(760, {
      runs,
      reviewRuns: [
        { id: 9001, conclusion: "success", at: "2026-12-10T10:05:00Z", names: runs.indexOf(real) },
      ],
    });
    const { gh, writes } = github([p]);
    const [result] = await sweep(options(gh));
    assert.equal(result.code, "high-risk-review");
    assert.equal(result.enqueued, false);
    assert.deepEqual(writes, []);
  }
});

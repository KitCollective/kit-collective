#!/usr/bin/env node
/**
 * Puts a green pull request with no attention trigger in the merge queue (harness-v2/72). It does
 * what the enqueue thread of WORKFLOW.md does, for the pull requests the rules already let merge
 * by themselves, and nothing for the others. It reads every fact from GitHub in its own process:
 * what a pull request or an agent says about its own state is never believed.
 *
 *   node scripts/auto-enqueue.mjs [--dry-run]
 *
 * Env: GH_TOKEN, GITHUB_REPOSITORY. AUTO_ENQUEUE=true switches it on (a repository variable that
 * only Nicklas sets; a pull request cannot set it). AUTO_ENQUEUE_DAILY_CEILING is the most merges
 * a day (default 100). `--dry-run` decides for every open pull request and writes nothing, also
 * with the switch off. Exit 1 when an enqueue failed, so the run shows red.
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { breakerOpen, decide } from "./lib/enqueue-decision.mjs";

const CHECK_NAME = "non-claude-review";
const REVIEW_WORKFLOW = "non-claude-review.yml";
const STATE_LINE = "review-state: ";
const LABEL = "auto-enqueued";
const DEFAULT_CEILING = 100;
const BREAKER_LIMIT = 3;

const ghApi = (args, input) =>
  execFileSync("gh", ["api", ...args], { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });

const READ = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      id state isDraft baseRefName headRefOid mergeStateStatus isInMergeQueue body
      mergeCommit { oid }
      labels(first: 50) { nodes { name } }
      reviews(last: 100) { nodes { state author { login } } }
    }
  }
}`;

const ENQUEUE = `mutation($id: ID!, $oid: GitObjectID!) {
  enqueuePullRequest(input: { pullRequestId: $id, expectedHeadOid: $oid }) {
    mergeQueueEntry { position }
  }
}`;

/** What the sweep reaches GitHub through; tests pass a fake `gh`. */
function outside({ gh = ghApi, repo = process.env.GITHUB_REPOSITORY, env = process.env, now }) {
  const ghLines = (path, jq) => gh(["--paginate", path, "--jq", jq]).split("\n").filter(Boolean);
  const graphql = (query, variables) =>
    JSON.parse(
      gh([
        "graphql",
        "-f",
        `query=${query}`,
        // A hash that is all digits would be read as a number under -F, so only the number is.
        ...Object.entries(variables).flatMap(([key, value]) =>
          typeof value === "number" ? ["-F", `${key}=${value}`] : ["-f", `${key}=${value}`],
        ),
      ]),
    ).data;
  return { gh, ghLines, graphql, repo, env, now: now ?? (() => new Date()) };
}

const firstLine = (error) =>
  String(error?.stderr || error?.message || error)
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("Command failed")) ?? "no output";

function readPull(io, number) {
  const [owner, name] = io.repo.split("/");
  const pr = io.graphql(READ, { owner, name, number }).repository.pullRequest;
  return {
    ...pr,
    labels: pr.labels.nodes.map((label) => label.name),
    reviews: pr.reviews.nodes.map((r) => ({ user: r.author?.login, state: r.state })),
  };
}

/** The check runs GitHub Actions wrote on a commit, oldest first. A run of another app is none. */
function runsOn(io, sha) {
  return io
    .ghLines(
      `repos/${io.repo}/commits/${sha}/check-runs?filter=all&per_page=100`,
      ".check_runs[] | @json",
    )
    .map((line) => JSON.parse(line))
    .filter((run) => run.app?.slug === "github-actions")
    .sort((a, b) => String(a.completed_at).localeCompare(String(b.completed_at)) || a.id - b.id);
}

/** The latest conclusion of each named check; a run that has not finished has none. */
function latestChecks(runs) {
  const latest = {};
  for (const run of runs) latest[run.name] = run.conclusion;
  return latest;
}

/** The verdict the review script wrote, not the workflow job of the same name (it has no output). */
function reviewOf(runs) {
  const run = runs.filter((r) => r.name === CHECK_NAME && r.output?.title === CHECK_NAME).at(-1);
  if (!run) return null;
  let round = Number.NaN;
  const first = String(run.output.text ?? "").split("\n", 1)[0];
  if (first.startsWith(STATE_LINE)) {
    try {
      round = JSON.parse(first.slice(STATE_LINE.length)).round;
    } catch {
      // Unreadable: the decision treats it as no review.
    }
  }
  return { conclusion: run.conclusion, summary: run.output.summary ?? "", round };
}

/**
 * How the latest `Non-Claude review` workflow run on this head ended. A check run can be written by
 * any workflow with a token, so the verdict is believed only beside this: a pull request cannot make
 * the base branch's workflow succeed. A read that fails is thrown, so a missing right shows red.
 */
function reviewRunOn(io, sha) {
  const runs = io
    .ghLines(
      `repos/${io.repo}/actions/workflows/${REVIEW_WORKFLOW}/runs?head_sha=${sha}&event=pull_request_target&per_page=20`,
      ".workflow_runs[] | @json",
    )
    .map((line) => JSON.parse(line))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return runs.at(-1)?.conclusion ?? null;
}

function requiredChecks(io) {
  try {
    return io.ghLines(
      `repos/${io.repo}/rules/branches/development`,
      '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context] | .[]',
    );
  } catch {
    return [];
  }
}

const searchPath = (io, query, extra = "") =>
  `search/issues?q=${encodeURIComponent(`repo:${io.repo} is:pr ${query}`)}${extra}`;

/** How an earlier auto-enqueued pull request ended: ok, fail or pending. */
function outcomeOf(io, number, required) {
  const pr = readPull(io, number);
  if (pr.state === "CLOSED") return "fail";
  if (pr.state === "OPEN") return pr.isInMergeQueue ? "pending" : "fail";
  const checks = latestChecks(runsOn(io, pr.mergeCommit.oid));
  if (required.some((name) => ["failure", "cancelled", "timed_out"].includes(checks[name])))
    return "fail";
  return required.every((name) => checks[name] === "success") ? "ok" : "pending";
}

/** The daily ceiling from the variable: a whole number from 0 up, else the default. */
function ceilingLimit(raw) {
  const limit = Number(raw);
  return String(raw ?? "").trim() !== "" && Number.isInteger(limit) && limit >= 0
    ? limit
    : DEFAULT_CEILING;
}

/** One request each: `--paginate` with `--jq` prints a line for every page, not one answer. */
function ceilingOf(io) {
  const today = io.now().toISOString().slice(0, 10);
  const query = searchPath(io, `is:merged label:${LABEL} merged:>=${today}`, "&per_page=1");
  return {
    merged: Number(io.gh([query, "--jq", ".total_count"])),
    limit: ceilingLimit(io.env.AUTO_ENQUEUE_DAILY_CEILING),
  };
}

function breakerOf(io, required) {
  const recent = io
    .gh([
      searchPath(io, `label:${LABEL}`, "&sort=updated&order=desc&per_page=10"),
      "--jq",
      ".items[].number",
    ])
    .split("\n")
    .filter(Boolean);
  return breakerOpen(
    recent.map((n) => outcomeOf(io, Number(n), required)),
    BREAKER_LIMIT,
  );
}

function enqueuedComment(pr, required, review) {
  return [
    `Put in the merge queue by the auto-enqueue workflow (harness-v2/72), on head ${pr.headRefOid}.`,
    "",
    `- Required checks green on that head: ${required.join(", ")}.`,
    `- Review: ${review.summary}`,
    "- Risk line: low or normal. No attention trigger found: no high-risk path, no `needs-nicklas`, no Decided by Nicklas section, no request for changes.",
    "",
    "The merge queue checks the review again for the whole group before it merges.",
  ].join("\n");
}

/**
 * One pass over the open pull requests into development.
 * @returns {Promise<{ number: number | null, code: string, reason: string, enqueued: boolean }[]>}
 */
export async function sweep({ dryRun = false, ...deps } = {}) {
  const io = outside(deps);
  const numbers = io
    .ghLines(`repos/${io.repo}/pulls?state=open&base=development&per_page=100`, ".[].number")
    .map(Number);
  const switchOn = dryRun || io.env.AUTO_ENQUEUE === "true";
  if (!switchOn) {
    return numbers.map((number) => ({
      number,
      code: "switch-off",
      reason: "AUTO_ENQUEUE is not on",
      enqueued: false,
    }));
  }
  const required = requiredChecks(io);
  const ceiling = ceilingOf(io);
  const breaker = required.length > 0 && breakerOf(io, required);
  const results = [];
  let enqueuedNow = 0;
  for (const number of numbers) {
    try {
      const pr = readPull(io, number);
      const runs = runsOn(io, pr.headRefOid);
      const files = io.ghLines(
        `repos/${io.repo}/pulls/${number}/files?per_page=100`,
        '.[] | [.filename, (.previous_filename // "")] | @tsv',
      );
      const review = reviewOf(runs);
      const answer = decide({
        switchOn,
        ceilingReached: ceiling.merged + enqueuedNow >= ceiling.limit,
        breakerOpen: breaker,
        pr: {
          state: pr.state.toLowerCase(),
          draft: pr.isDraft,
          base: pr.baseRefName,
          mergeStateStatus: pr.mergeStateStatus,
          queued: pr.isInMergeQueue,
          labels: pr.labels,
          body: pr.body,
        },
        files: files.map((line) => line.split("\t")[0]),
        renamedFrom: files.map((line) => line.split("\t")[1]).filter(Boolean),
        required,
        checks: { ...latestChecks(runs), [CHECK_NAME]: review?.conclusion ?? null },
        review,
        reviewRun: reviewRunOn(io, pr.headRefOid),
        reviews: pr.reviews,
      });
      let enqueued = false;
      let { code, reason } = answer;
      if (answer.enqueue && !dryRun) {
        try {
          io.graphql(ENQUEUE, { id: pr.id, oid: pr.headRefOid });
          enqueued = true;
          enqueuedNow += 1;
          io.gh(
            ["-X", "POST", `repos/${io.repo}/issues/${number}/labels`, "--input", "-"],
            JSON.stringify({ labels: [LABEL] }),
          );
          io.gh(
            ["-X", "POST", `repos/${io.repo}/issues/${number}/comments`, "--input", "-"],
            JSON.stringify({ body: enqueuedComment(pr, required, review) }),
          );
        } catch (error) {
          if (!enqueued) {
            code = "enqueue-failed";
            reason = firstLine(error);
          } else {
            reason = `${reason}; but the label or the comment failed: ${firstLine(error)}`;
          }
        }
      }
      results.push({ number, code, reason, enqueued });
    } catch (error) {
      results.push({ number, code: "read-failed", reason: firstLine(error), enqueued: false });
    }
  }
  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes("--dry-run");
  const results = await sweep({ dryRun });
  for (const r of results) {
    const verb = r.enqueued
      ? "enqueued"
      : dryRun && r.code === "ok"
        ? "would enqueue"
        : "left alone";
    console.log(`#${r.number} ${verb}: ${r.code}: ${r.reason}`);
  }
  if (results.length === 0) console.log("no open pull request into development");
  if (results.some((r) => r.code === "enqueue-failed" || r.code === "read-failed")) {
    process.exitCode = 1;
  }
}

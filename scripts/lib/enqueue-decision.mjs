/**
 * When a pull request may enter the merge queue without a person (harness-v2/72). Facts in, one
 * answer out, no I/O: the caller reads every fact from GitHub itself, so nothing a pull request
 * or an agent says about its own state can change the answer. harness-v2/45's merge gate calls
 * this too, so the two do not decide differently.
 *
 * The answer is a refusal unless every condition holds; the first refusal in the order below is
 * the one reported. A fact the function cannot judge is attention, never a pass.
 */
import {
  CHECK_NAME,
  highRiskFiles,
  judgeReview,
  MAX_ROUNDS,
  passes,
  readDecided,
} from "./review-risk.mjs";

const HIGH_RISK_REVIEW = /^High risk\./;
const LIMIT_REACHED = /Round limit reached/;
const RISK_LINE = /^[ \t]*risk:[ \t]*(\S+)[ \t]*$/im;
const ACCEPTED_RISK = new Set(["low", "normal"]);
const FLAG = "needs-nicklas";

const refuse = (code, reason) => ({ enqueue: false, code, reason });

/** The body without fenced code and HTML comments: a Risk line there is an example, not a claim. */
export function visibleText(body) {
  const lines = [];
  let fence = null;
  for (const line of String(body ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      if (!fence) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
    } else if (!fence) {
      lines.push(line);
    }
  }
  return lines.join("\n");
}

/** The Risk the pull request description declares, lower case, or null. */
function declaredRisk(body) {
  return RISK_LINE.exec(visibleText(body))?.[1].toLowerCase() ?? null;
}

/**
 * Three failures in a row stop it (ADR-0087 point 7). `outcomes` are how the pull requests this
 * workflow enqueued ended, newest first: `ok`, `fail`, or `pending` (still in the queue, which is
 * neither). Only a later success closes the breaker again.
 * @param {("ok" | "fail" | "pending")[]} outcomes
 */
export function breakerOpen(outcomes, limit = 3) {
  const settled = outcomes.filter((outcome) => outcome !== "pending").slice(0, limit);
  return settled.length === limit && settled.every((outcome) => outcome === "fail");
}

/** Who still asks for changes: the latest verdict of each reviewer, comments aside. */
function openRequests(reviews) {
  const latest = new Map();
  for (const review of reviews) {
    if (["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(review.state)) {
      latest.set(review.user, review.state);
    }
  }
  return [...latest.values()].filter((state) => state === "CHANGES_REQUESTED").length;
}

/**
 * @param {{
 *   switchOn: boolean,
 *   ceilingReached: boolean,
 *   breakerOpen: boolean,
 *   pr: { state: string, draft: boolean, base: string, mergeStateStatus: string,
 *         queued: boolean, labels: string[], body: string | null },
 *   files: string[],
 *   renamedFrom?: string[],
 *   required: string[],
 *   checks: Record<string, string | null>,
 *   head: string,
 *   checkRuns: object[],
 *   workflowRuns: object[],
 *   reviews: { user: number | string, state: string, commit?: string }[],
 * }} facts
 *   `checkRuns` and `workflowRuns` are GitHub's own objects for the head: the review's verdict is
 *   found in them by scripts/lib/review-risk.mjs, the one function that says which check run is the
 *   review's, here and in the merge queue. A verdict handed over in any other shape is not read.
 * @returns {{ enqueue: boolean, code: string, reason: string }}
 */
export function decide(facts) {
  const { pr } = facts;
  if (!facts.switchOn) return refuse("switch-off", "AUTO_ENQUEUE is not on");
  if (facts.breakerOpen) return refuse("breaker", "three failures in a row: the breaker is open");
  if (facts.ceilingReached) return refuse("ceiling", "the daily ceiling of merges is reached");
  if (pr.state !== "open") return refuse("not-open", `the pull request is ${pr.state}`);
  if (pr.draft) return refuse("draft", "the pull request is a draft");
  if (pr.base !== "development")
    return refuse("wrong-base", `the base is ${pr.base}, not development`);
  if (pr.queued) return refuse("already-queued", "the pull request is already in the merge queue");
  if (pr.mergeStateStatus !== "CLEAN") {
    return refuse("not-clean", `the merge state is ${pr.mergeStateStatus}, not CLEAN`);
  }
  if (facts.required.length === 0) {
    return refuse("no-required-checks", "the list of required checks could not be read");
  }
  // The review's own check is judged below, from the run that wrote it, never from its name.
  const notGreen = facts.required.filter(
    (name) => name !== CHECK_NAME && facts.checks[name] !== "success",
  );
  if (notGreen.length > 0) {
    return refuse("check-not-green", `not green on the head: ${notGreen.join(", ")}`);
  }
  const judged = judgeReview({
    checkRuns: facts.checkRuns,
    workflowRuns: facts.workflowRuns,
    sha: facts.head,
  });
  // No word of Nicklas's is looked for here: a head lifted at the round limit is attention.
  if (judged?.lifted) {
    return refuse("round-limit", "the review went past its round limit: Nicklas's word is needed");
  }
  if (!passes(judged)) {
    return refuse(
      "no-review",
      "no successful Non-Claude review workflow run on the head names a successful verdict; a check run alone is not believed",
    );
  }
  const review = {
    summary: judged.check.output.summary ?? "",
    round: judged.state?.round,
  };
  if (!Number.isInteger(review.round)) {
    return refuse("no-review", "the round of the review verdict cannot be read");
  }
  if (LIMIT_REACHED.test(review.summary) || review.round > MAX_ROUNDS) {
    return refuse("round-limit", "the review went past its round limit: Nicklas's word is needed");
  }
  if (HIGH_RISK_REVIEW.test(review.summary)) {
    return refuse("high-risk-review", "the review read the pull request as high risk");
  }
  const risky = highRiskFiles([...facts.files, ...(facts.renamedFrom ?? [])]);
  if (risky.length > 0) {
    return refuse("high-risk-path", `changes a high-risk path: ${risky.slice(0, 3).join(", ")}`);
  }
  if (pr.labels.includes(FLAG)) return refuse("flagged", `the pull request carries ${FLAG}`);
  const decided = readDecided(pr.body);
  if (decided.section || decided.problem) {
    return refuse("decided", "the description has a Decided by Nicklas section");
  }
  const risk = declaredRisk(pr.body);
  if (!ACCEPTED_RISK.has(risk)) {
    return refuse(
      "risk-line",
      `the Risk line is ${risk ? `"${risk}"` : "missing"}; low or normal is needed`,
    );
  }
  if (openRequests(facts.reviews) > 0) {
    return refuse("blocking-review", "a review still asks for changes");
  }
  return { enqueue: true, code: "ok", reason: "all conditions hold" };
}

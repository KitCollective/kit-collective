// harness-v2/68: GitHub and OpenRouter as the review script sees them. Both are fakes: no test
// reaches GitHub or a model.
import { REVIEWERS } from "../../../lib/review-risk.mjs";
import { queue as queueScript, review, word } from "../../../non-claude-review.mjs";

export const REPO = "KitCollective/kit-collective";
export const NUMBER = 41;
export const REVIEW_WORKFLOW_PATH = ".github/workflows/non-claude-review.yml";
const DEFAULT_BRANCH_TIP = "d".repeat(40);
export const [GLM, DEEPSEEK] = REVIEWERS;

/**
 * A unified diff as the GitHub API gives it.
 * @param {Record<string, { at?: number, lines: string[] } | { raw: string }>} files
 *   Each line starts with " ", "+" or "-". `at` is the first line number of the hunk.
 */
export function diffOf(files) {
  return Object.entries(files)
    .map(([path, { at = 1, lines, raw }]) => {
      if (raw) return `diff --git a/${path} b/${path}\n${raw}`;
      const old = lines.filter((l) => !l.startsWith("+")).length;
      const added = lines.filter((l) => !l.startsWith("-")).length;
      return [
        `diff --git a/${path} b/${path}`,
        "index 1111111..2222222 100644",
        `--- a/${path}`,
        `+++ b/${path}`,
        `@@ -${at},${old} +${at},${added} @@`,
        ...lines,
      ].join("\n");
    })
    .join("\n")
    .concat("\n");
}

/** A finding with its whole proof; `overrides` breaks it. */
export const finding = (overrides = {}) => ({
  title: "the guard lets everything through",
  file: "scripts/guard.mjs",
  side: "added",
  line: 2,
  text: "  return true;",
  input: "node -e 'allowed(\"rm -rf /\")'",
  expected: "false",
  actual: "true",
  ...overrides,
});

/** A model answer in the format the prompt asks for. */
export function reply({ verdict = "APPROVE", findings = [], open, fixed, block = true } = {}) {
  const body = JSON.stringify({ findings, ...(open ? { open } : {}), ...(fixed ? { fixed } : {}) });
  const lines = block ? ["BEGIN FINDINGS", body, "END FINDINGS"] : [];
  return ["Looked at it.", ...lines, `VERDICT: ${verdict}`].join("\n");
}

const respond = (content, finish = "stop") => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ finish_reason: finish, message: { content } }] }),
});

/** The ways a call gives no answer. */
export const noAnswer = {
  empty: () => respond(""),
  truncated: () => respond(reply(), "length"),
  unparsable: () => respond("I think it is fine."),
  timeout: () => {
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  },
  network: () => {
    throw new TypeError("fetch failed");
  },
  http402: () => ({ ok: false, status: 402, json: async () => ({}) }),
  http429: () => ({ ok: false, status: 429, json: async () => ({}) }),
  http500: () => ({ ok: false, status: 500, json: async () => ({}) }),
};

/**
 * One pull request over time. `push` gives it a new head, `run` reviews the head, and the check
 * runs the script writes stay for the next run, as on GitHub.
 */
export function world({
  diff,
  files,
  body = "",
  baseRef = "development",
  forbidActions = false,
  more,
  number = NUMBER,
  branch = "a-branch",
  stack: stackAtStart,
} = {}) {
  const heads = new Map();
  const checks = [];
  const runs = [];
  let runIds = 48_000_000_000 + (number - NUMBER) * 1000;
  const calls = [];
  const reads = [];
  let head = null;
  let description = body;
  let clock = 0;
  let ancestors = [];
  /** Commits GitHub no longer serves, as a compare names them. */
  const lost = new Set();
  let script = [];
  /** What GitHub says about the stack the pull request is in; null: in none. */
  let stack = stackAtStart ?? null;
  /** The log of the review job of each run, as the runner writes it: a timestamp on every line. */
  const logs = new Map();
  const logLine = (runId, text) => {
    clock += 1;
    const at = new Date(Date.UTC(2026, 11, 9, 0, 0, clock)).toISOString().replace("Z", "0000Z");
    logs.set(runId, `${logs.get(runId) ?? ""}${at} ${text}\n`);
  };
  /** What the script prints while `work` runs goes to the log of that run. */
  const logging = (runId, work) => {
    const print = console.log;
    console.log = (...parts) => logLine(runId, parts.join(" "));
    const done = () => {
      console.log = print;
    };
    try {
      const result = work();
      if (result?.then) return result.finally(done);
      done();
      return result;
    } catch (error) {
      done();
      throw error;
    }
  };

  const record = (sha, run) => {
    clock += 1;
    const at = new Date(Date.UTC(2026, 11, 9, 0, 0, clock)).toISOString();
    checks.push({ id: clock, head_sha: sha, completed_at: at, ...run });
    return checks.at(-1);
  };

  /**
   * A workflow run as GitHub lists it. By default the review workflow's own run for this head: a
   * `pull_request_target` run, whose head_sha is the pull request's head.
   */
  const startRun = ({
    path = REVIEW_WORKFLOW_PATH,
    event = "pull_request_target",
    sha = head,
    conclusion = null,
  } = {}) => {
    clock += 1;
    runIds += 1;
    runs.push({
      id: runIds,
      path,
      event,
      head_sha: sha,
      head_branch: branch,
      status: conclusion ? "completed" : "in_progress",
      conclusion,
      created_at: new Date(Date.UTC(2026, 11, 9, 0, 0, clock)).toISOString(),
    });
    return runs.at(-1);
  };
  const endRun = (run, conclusion) => Object.assign(run, { status: "completed", conclusion });

  // The default pull request keeps its plain head names; another one gets names of its own.
  const shaOf = (n) => String(number === NUMBER ? n : number * 1000 + n).padStart(40, "0");
  let parent = "b".repeat(40);
  /**
   * A new head. `base` is the head of the layer below, which a pull request in a stack names as its
   * base commit; it stays as it was when not given.
   */
  const push = (nextDiff, { rewrite = false, files: nextFiles, base } = {}) => {
    const sha = shaOf(heads.size + 1);
    ancestors = rewrite ? [] : [...heads.keys()];
    if (base) parent = base;
    heads.set(sha, { diff: nextDiff, files: nextFiles, base: parent });
    head = sha;
    return sha;
  };

  const gh = (args, input) => {
    const path = args.find((a) => a.startsWith("repos/"));
    reads.push(path);
    const wantsDiff = args.some((a) => a.includes("v3.diff"));
    const prefix = `repos/${REPO}/`;
    const rest = path.slice(prefix.length);
    if (args.includes("POST")) {
      const body = JSON.parse(input);
      const made = record(body.head_sha, { ...body, app: { slug: "github-actions" } });
      return JSON.stringify({ id: made.id });
    }
    if (rest === `pulls/${number}`) {
      if (wantsDiff) return heads.get(head).diff;
      return JSON.stringify({
        title: "t",
        body: description,
        head: { sha: head, ref: branch },
        base: { ref: baseRef, sha: heads.get(head).base },
        // GitHub names the stack's base as it is for the whole stack; its sha is the one at creation.
        ...(stack ? { stack: { number: 8, position: 2, size: 3, base: { ref: stack.base, sha: "5".repeat(40) } } } : {}),
      });
    }
    if (rest.startsWith(`pulls/${number}/files`)) {
      const listed = heads.get(head).files ?? files ?? [...heads.get(head).diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
      return listed.join("\n");
    }
    if (rest.startsWith("actions/workflows/non-claude-review.yml/runs")) {
      if (forbidActions) throw new Error("gh: Resource not accessible by integration (HTTP 403)");
      const query = new URL(`https://github.invalid/${rest}`).searchParams;
      const listed = runs
        .filter((r) => !query.has("head_sha") || r.head_sha === query.get("head_sha"))
        .filter((r) => !query.has("branch") || r.head_branch === query.get("branch"))
        .filter((r) => !query.has("event") || r.event === query.get("event"));
      // `gh --jq '.workflow_runs[] | @json'` prints one run a line.
      return listed.map((r) => JSON.stringify(r)).join("\n");
    }
    const jobsOf = rest.match(/^actions\/runs\/(\d+)\/jobs/);
    if (jobsOf) {
      if (forbidActions) throw new Error("gh: Resource not accessible by integration (HTTP 403)");
      return JSON.stringify({ jobs: [{ id: Number(jobsOf[1]) + 1, name: "review" }] });
    }
    const logOf = rest.match(/^actions\/jobs\/(\d+)\/logs/);
    if (logOf) {
      if (!args.includes("--allow-escape-sequences")) throw new Error("gh: the response contains terminal escape sequences");
      const text = logs.get(Number(logOf[1]) - 1);
      if (text === undefined) throw new Error("gh: Not Found (HTTP 404)");
      return text;
    }
    if (rest.startsWith(`pulls/${number}/commits`)) return [...heads.keys()].join("\n");
    if (rest.startsWith("commits/")) {
      const sha = rest.split("/")[1];
      return checks
        .filter((c) => c.head_sha === sha)
        .map((c) => JSON.stringify(c))
        .join("\n");
    }
    if (rest.startsWith("compare/")) {
      const [from, to] = rest.slice("compare/".length).split("?")[0].split("...");
      if (lost.has(from) || lost.has(to) || (wantsDiff && !heads.has(to))) {
        throw new Error("gh: Not Found (HTTP 404)");
      }
      if (wantsDiff) return heads.get(to).diff;
      if (from === "merge-base") {
        return JSON.stringify({
          commits: [{ commit: { message: `Merge pull request #${number} from x` } }],
        });
      }
      const status = from === to ? "identical" : ancestors.includes(from) ? "ahead" : "diverged";
      return JSON.stringify({ status });
    }
    // What a test adds to GitHub beyond the review's own calls; undefined: not mine.
    const extra = more?.(rest, args);
    if (extra !== undefined) return extra;
    // Nobody commented or reviewed, unless a test says so.
    if (rest.startsWith(`issues/${number}/comments`) || rest.startsWith(`pulls/${number}/reviews`)) return "";
    throw new Error(`unexpected call: ${args.join(" ")}`);
  };

  const fetch = async (_url, init) => {
    const sent = JSON.parse(init.body);
    calls.push({ model: sent.model, prompt: sent.messages[0].content, body: sent });
    const next = script.shift();
    if (!next) throw new Error(`no answer scripted for call ${calls.length}`);
    return typeof next === "function" ? next() : respond(next);
  };

  const deps = { gh, repo: REPO, sleep: async () => {} };

  /** Reviews the head as the workflow does: its own run, which ends with the verdict. */
  const run = async (...answers) => {
    script = answers;
    const before = calls.length;
    const checked = checks.length;
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetch;
    const workflowRun = startRun();
    let conclusion;
    try {
      conclusion = await logging(workflowRun.id, () =>
        review(number, { ...deps, env: { GITHUB_RUN_ID: String(workflowRun.id) } }),
      );
    } finally {
      globalThis.fetch = realFetch;
    }
    endRun(workflowRun, conclusion === "success" ? "success" : "failure");
    if (script.length) throw new Error(`${script.length} scripted answers were never asked for`);
    const written = checks.slice(checked);
    if (written.length !== 1) throw new Error(`the run wrote ${written.length} check runs`);
    const [check] = written;
    return {
      conclusion: check.conclusion,
      summary: check.output.summary,
      text: check.output.text,
      calls: calls.slice(before),
      models: calls.slice(before).map((c) => c.model),
      prompt: calls.at(before)?.prompt,
    };
  };

  /** Nicklas's word arrives on the head; resolves with the check it wrote, or null for none. */
  const lift = () => {
    const before = checks.length;
    // The comment's own run: an `issue_comment` run, whose head_sha is the default branch's tip.
    const commentRun = startRun({ event: "issue_comment", sha: DEFAULT_BRANCH_TIP });
    const conclusion = logging(commentRun.id, () =>
      word(number, { ...deps, env: { GITHUB_RUN_ID: String(commentRun.id) } }),
    );
    endRun(commentRun, "success");
    const [check] = checks.slice(before);
    if (conclusion === null) return { conclusion: null, written: 0 };
    const { summary, text } = check.output;
    return { conclusion, summary, text, written: checks.length - before };
  };

  const mergeQueue = () =>
    queueScript({ ...deps, env: { MERGE_GROUP_BASE_SHA: "merge-base", MERGE_GROUP_HEAD_SHA: "g" } });

  push(diff, { files });
  /** The pull request's description is edited; the head stays. */
  const edit = (next) => {
    description = next;
  };

  /**
   * A check run named like the verdict, written by some workflow with a token. `cites` is the run
   * it names in `external_id`, if any; the title and the app are the ones the script uses.
   */
  const forge = ({ conclusion = "success", cites, text = "", sha = head, summary = "Approved" } = {}) =>
    record(sha, {
      name: "non-claude-review",
      app: { slug: "github-actions" },
      conclusion,
      ...(cites === undefined ? {} : { external_id: String(cites) }),
      output: { title: "non-claude-review", summary, text },
    });

  /**
   * A check run as the review script writes it: the run's own log names it. `fields` are the
   * check run's; the run is the one it belongs to.
   */
  const genuine = (workflowRun, fields, sha = head) => {
    const made = record(sha, {
      name: "non-claude-review",
      app: { slug: "github-actions" },
      external_id: String(workflowRun.id),
      ...fields,
    });
    logLine(workflowRun.id, `verdict-check-run: ${made.id}`);
    return made;
  };

  /** True when a read of GitHub is about this pull request or one of its commits and runs. */
  const owns = (rest) => {
    const here = (prefix) => rest === prefix || [`${prefix}/`, `${prefix}?`].some((p) => rest.startsWith(p));
    if (here(`pulls/${number}`) || rest.startsWith(`issues/${number}/`)) return true;
    const sha = rest.match(/^commits\/([^/]+)\//)?.[1];
    if (sha) return heads.has(sha);
    const query = rest.startsWith("actions/workflows/") ? new URL(`https://github.invalid/${rest}`).searchParams : null;
    if (query) return heads.has(query.get("head_sha")) || query.get("branch") === branch;
    const runOf = rest.match(/^actions\/runs\/(\d+)\/jobs/)?.[1] ?? null;
    const jobOf = rest.match(/^actions\/jobs\/(\d+)\/logs/)?.[1] ?? null;
    const id = runOf ?? (jobOf === null ? null : String(Number(jobOf) - 1));
    return id !== null && runs.some((r) => String(r.id) === id);
  };

  /** Commits GitHub no longer serves: a compare that names one is not found. */
  const lose = (sha) => lost.add(sha);
  /** The pull request is put in a stack after it was opened. */
  const attach = (next) => {
    stack = next;
  };

  return {
    run,
    lift,
    gh,
    owns,
    lose,
    attach,
    number,
    genuine,
    push,
    edit,
    record,
    forge,
    logLine,
    logs,
    startRun,
    endRun,
    checks,
    runs,
    calls,
    reads,
    queue: mergeQueue,
    head: () => head,
  };
}

/**
 * One merge group of several pull requests, each its own `world`: the queue reads them all, and
 * GitHub answers each read from the pull request it is about.
 */
export function group(...worlds) {
  const prefix = `repos/${REPO}/`;
  const gh = (args, input) => {
    const path = args.find((a) => a.startsWith("repos/"));
    const rest = path.slice(prefix.length);
    if (rest.startsWith("compare/merge-base...")) {
      return JSON.stringify({
        commits: worlds.map((w) => ({ commit: { message: `Merge pull request #${w.number} from x` } })),
      });
    }
    const owner = worlds.find((w) => w.owns(rest));
    if (!owner) throw new Error(`no pull request in the group owns: ${args.join(" ")}`);
    return owner.gh(args, input);
  };
  const queue = () =>
    queueScript({
      gh,
      repo: REPO,
      sleep: async () => {},
      env: { MERGE_GROUP_BASE_SHA: "merge-base", MERGE_GROUP_HEAD_SHA: "g" },
    });
  return { queue };
}

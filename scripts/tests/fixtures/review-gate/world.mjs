// harness-v2/68: GitHub and OpenRouter as the review script sees them. Both are fakes: no test
// reaches GitHub or a model.
import { REVIEWERS } from "../../../lib/review-risk.mjs";
import { queue, review, word } from "../../../non-claude-review.mjs";

export const REPO = "KitCollective/kit-collective";
export const NUMBER = 41;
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
  emptyRuns = false,
  more,
} = {}) {
  const heads = new Map();
  const checks = [];
  const calls = [];
  const reads = [];
  let head = null;
  let description = body;
  let clock = 0;
  let ancestors = [];
  let script = [];

  const record = (sha, run) => {
    clock += 1;
    const at = new Date(Date.UTC(2026, 11, 9, 0, 0, clock)).toISOString();
    checks.push({ id: clock, head_sha: sha, completed_at: at, ...run });
    return checks.at(-1);
  };

  const push = (nextDiff, { rewrite = false, files: nextFiles } = {}) => {
    const sha = String(heads.size + 1).padStart(40, "0");
    ancestors = rewrite ? [] : [...heads.keys()];
    heads.set(sha, { diff: nextDiff, files: nextFiles });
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
      record(body.head_sha, { ...body, app: { slug: "github-actions" } });
      return "{}";
    }
    if (rest === `pulls/${NUMBER}`) {
      if (wantsDiff) return heads.get(head).diff;
      return JSON.stringify({
        title: "t",
        body: description,
        head: { sha: head, ref: "a-branch" },
        base: { ref: baseRef },
      });
    }
    if (rest.startsWith(`pulls/${NUMBER}/files`)) {
      const listed = heads.get(head).files ?? files ?? [...heads.get(head).diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
      return listed.join("\n");
    }
    if (rest.startsWith("actions/workflows/non-claude-review.yml/runs")) {
      if (forbidActions) throw new Error("gh: Resource not accessible by integration (HTTP 403)");
      return emptyRuns ? "" : [...heads.keys()].reverse().join("\n");
    }
    if (rest.startsWith(`pulls/${NUMBER}/commits`)) return [...heads.keys()].join("\n");
    if (rest.startsWith("commits/")) {
      const sha = rest.split("/")[1];
      return checks
        .filter((c) => c.head_sha === sha)
        .map((c) => JSON.stringify(c))
        .join("\n");
    }
    if (rest.startsWith("compare/")) {
      const [from, to] = rest.slice("compare/".length).split("?")[0].split("...");
      if (wantsDiff) return heads.get(to).diff;
      if (from === "merge-base") {
        return JSON.stringify({
          commits: [{ commit: { message: `Merge pull request #${NUMBER} from x` } }],
        });
      }
      const status = from === to ? "identical" : ancestors.includes(from) ? "ahead" : "diverged";
      return JSON.stringify({ status });
    }
    // What a test adds to GitHub beyond the review's own calls; undefined: not mine.
    const extra = more?.(rest, args);
    if (extra !== undefined) return extra;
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

  /** Reviews the head; `answers` are given to the model calls in order. */
  const run = async (...answers) => {
    script = answers;
    const before = calls.length;
    const checked = checks.length;
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetch;
    try {
      await review(NUMBER, deps);
    } finally {
      globalThis.fetch = realFetch;
    }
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
    const conclusion = word(NUMBER, deps);
    const [check] = checks.slice(before);
    if (conclusion === null) return { conclusion: null, written: 0 };
    const { summary, text } = check.output;
    return { conclusion, summary, text, written: checks.length - before };
  };

  const mergeQueue = () =>
    queue({ ...deps, env: { MERGE_GROUP_BASE_SHA: "merge-base", MERGE_GROUP_HEAD_SHA: "g" } });

  push(diff, { files });
  /** The pull request's description is edited; the head stays. */
  const edit = (next) => {
    description = next;
  };

  return { run, lift, push, edit, record, checks, calls, reads, queue: mergeQueue, head: () => head };
}

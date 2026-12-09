/**
 * What the world says to `scripts/waiting-time.mjs`, offline: recorded GitHub and T3 replies, and
 * real throwaway git repositories for ticket history. `run` is the script's only way out, and every
 * call it makes is kept in `calls`.
 */
import "./offline-github.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { main } from "../waiting-time.mjs";

/** Made-up check names, so a script that typed the real ones in would measure nothing. */
export const RULES = [
  { type: "deletion" },
  {
    type: "required_status_checks",
    parameters: {
      required_status_checks: [
        { context: "unit", integration_id: 15368 },
        { context: "second-opinion", integration_id: 15368 },
      ],
    },
  },
];

export const CONFIG = {
  github: { ownerRepo: "acme/shop" },
  lanes: { integration: "development" },
  private: { repo: "acme/shop-private", branch: "main" },
};

export function pull(number, mergedAt, { sha = `head${number}` } = {}) {
  return { number, merged_at: mergedAt, updated_at: mergedAt, head: { sha } };
}

export function check(name, sha, completedAt, conclusion = "success", appId = 15368) {
  return {
    name,
    head_sha: sha,
    status: "completed",
    conclusion,
    completed_at: completedAt,
    app: { id: appId },
  };
}

/** Both required checks green on one head at one time. */
export function green(sha, completedAt) {
  return [check("unit", sha, completedAt), check("second-opinion", sha, completedAt)];
}

export function ask(name, startedAt, endedAt = null) {
  return { name, kind: "ask", status: endedAt ? "completed" : "running", startedAt, endedAt };
}

export function workflowRun(runId, steps, { workflow = "kc-issue", endedAt = null } = {}) {
  return { run: { runId, workflow, startedAt: "2026-11-01T00:00:00Z", endedAt }, steps };
}

function git(dir, args, date) {
  const env = date
    ? { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
    : process.env;
  return execFileSync("git", args, { cwd: dir, env, encoding: "utf8", maxBuffer: 64e6 });
}

/** A repository whose commits carry the given times. `commit` writes, renames and removes files. */
export function repository() {
  const dir = mkdtempSync(join(tmpdir(), "waiting-time-repo-"));
  git(dir, ["init", "--quiet", "--initial-branch=main"]);
  git(dir, ["config", "user.name", "t"]);
  git(dir, ["config", "user.email", "t@example.invalid"]);
  git(dir, ["config", "commit.gpgsign", "false"]);
  const commit = (date, { write = {}, rename = {}, remove = [] } = {}) => {
    for (const [path, text] of Object.entries(write)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    for (const [from, to] of Object.entries(rename)) {
      mkdirSync(dirname(join(dir, to)), { recursive: true });
      renameSync(join(dir, from), join(dir, to));
    }
    for (const path of remove) rmSync(join(dir, path));
    git(dir, ["add", "--all"]);
    git(dir, ["commit", "--quiet", "--allow-empty", "-m", "change"], date);
  };
  return { dir, commit };
}

export function ticket(status, title = "Secret ticket title") {
  return `# ${title}\n\nStatus: ${status}\nBlocked by: none\n\n## Notes\n\nPrivate words.\n`;
}

/** A history with one ticket that never waited, so the source reads as present and quiet. */
export function quietRepository(folder) {
  const repo = repository();
  repo.commit("2026-11-01T00:00:00Z", {
    write: { [`${folder}/quiet/issues/01-nothing.md`]: ticket("ready") },
  });
  return repo;
}

export function issue(number, events, { closedAt = null } = {}) {
  return {
    number,
    closedAt,
    timelineItems: {
      pageInfo: { hasNextPage: false },
      nodes: events.map(([createdAt, previousStatus, status]) => ({
        createdAt,
        previousStatus,
        status,
      })),
    },
  };
}

const page = (path) => Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1);
const slice = (list, path) => list.slice((page(path) - 1) * 100, page(path) * 100);

export function world({
  rules = RULES,
  pulls = [],
  checks = [],
  statuses = {},
  /** A server with no kc-issue run at all is the wrong machine, so there is always one. */
  runs = [workflowRun("run-old", [], { endedAt: "2026-11-01T01:00:00Z" })],
  issues = [],
  projects = 1,
  publicRepo = quietRepository(".scratch"),
  privateRepo = quietRepository("tracker"),
  failing = () => false,
} = {}) {
  const calls = [];
  const rest = (path) => {
    if (path.includes("/rules/branches/")) return rules;
    if (path.includes("/pulls?")) {
      const newestFirst = [...pulls].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      return slice(newestFirst, path);
    }
    const one = /\/pulls\/(\d+)$/.exec(path);
    if (one) {
      const found = pulls.find((p) => p.number === Number(one[1]));
      return found ?? { number: Number(one[1]), merged_at: null, head: { sha: "open" } };
    }
    const runsOf = /\/commits\/([^/]+)\/check-runs/.exec(path);
    if (runsOf) {
      const all = checks.filter((c) => c.head_sha === runsOf[1] || c.listedOn === runsOf[1]);
      return { total_count: all.length, check_runs: slice(all, path) };
    }
    const statusesOf = /\/commits\/([^/]+)\/statuses/.exec(path);
    if (statusesOf) return slice(statuses[statusesOf[1]] ?? [], path);
    throw new Error(`no recorded reply for ${path}`);
  };
  const run = (command, args) => {
    calls.push([command, ...args]);
    if (failing(command, args)) throw new Error("connection refused");
    if (command === "gh" && args[1] === "graphql") {
      const from = Number(args.find((a) => a.startsWith("cursor="))?.slice(7) ?? 0);
      const pageInfo = { hasNextPage: from + 50 < issues.length, endCursor: String(from + 50) };
      return JSON.stringify({
        data: {
          organization: { projectsV2: { totalCount: projects } },
          repository: { issues: { pageInfo, nodes: issues.slice(from, from + 50) } },
        },
      });
    }
    if (command === "gh") return JSON.stringify(rest(args[1]));
    if (command === "t3" && args[1] === "list") return JSON.stringify(runs.map((r) => r.run));
    if (command === "t3") return JSON.stringify(runs.find((r) => r.run.runId === args[2]));
    if (command === "git") {
      const dir = args[args.indexOf("-C") + 1];
      if (args.includes("ls-remote")) {
        return `${git(dir, ["rev-parse", "HEAD"]).trim()}\t${args.at(-1)}\n`;
      }
      return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64e6 });
    }
    throw new Error(`no recorded reply for ${command}`);
  };
  return { run, calls, publicDir: publicRepo.dir, privateDir: privateRepo.dir };
}

/** Runs the script against a world and reads back what Nicklas would see. */
export function measure(given, argv, { now = "2026-12-20T00:00:00Z", files = {} } = {}) {
  const out = [];
  const errors = [];
  const code = main(argv, {
    run: given.run,
    now: () => new Date(now),
    log: (line) => out.push(line),
    error: (line) => errors.push(line),
    config: CONFIG,
    publicDir: given.publicDir,
    privateDir: given.privateDir,
    readFile: (path) => files[path],
  });
  const text = out.join("\n");
  const cells = (line) => line.split(/\s{2,}/);
  const [table = "", notMeasured = ""] = text.split("\nnot measured:\n");
  const rows = table
    .split("\n")
    .map(cells)
    .filter((row) => ["merges", "questions", "needs-decision"].includes(row[0]) && row.length === 5)
    .map(([source, id, start, end, hours]) => ({ source, id, start, end, hours }));
  return {
    code,
    text,
    rows,
    ids: rows.map((row) => row.id).sort(),
    notMeasured: notMeasured.split("\n").filter(Boolean).map(cells),
    errors: errors.join("\n"),
  };
}

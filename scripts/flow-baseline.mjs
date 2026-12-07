#!/usr/bin/env node
/**
 * The baseline of the flow (harness-v2/24): per ticket the review rounds, tokens and stops for the
 * approver, each with its source, and what could not be found. Read-only: it reads the run log, this
 * repository's session logs and pull requests, and writes to stdout. The output is private: keep it
 * out of this repository.
 *
 * Usage:
 *   node scripts/flow-baseline.mjs                     the last 10 merged tickets
 *   node scripts/flow-baseline.mjs <effort>/NN [...]   named tickets
 *   Options:
 *     --last n           how many merged tickets (default 10)
 *     --repo owner/name  also read pull requests of this repository (repeatable)
 *     --limit n          pull requests listed per repository and search (default 2000); a list that
 *                        reaches it makes the numbers minimums
 *     --logs dir         read session logs from this folder instead, as they are (repeatable)
 *     --no-logs          read no session logs
 *     --run-log path     the run log (default: the one scripts/run-log.mjs writes)
 *     --json             machine-readable output
 *
 * Without --logs, only log folders named after this repository are opened (its checkout, its
 * worktrees and a sibling `<repository>-private`), and only sessions whose recorded working
 * directories lie there are used. Exit: 0 printed, 2 usage error or `gh` unusable.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  assign,
  coverage,
  laneBranches,
  lastMergedTickets,
  measureTicket,
  method,
  notAttributed,
  renderText,
  settleCopies,
  TICKET_ID,
  ticketReferences,
} from "./lib/flow-baseline.mjs";
import { CHILD, ownCheckouts, readSessions } from "./lib/flow-sources.mjs";
import { logPath, mainCheckout } from "./lib/run-log.mjs";

/** Room above this repository's pull requests, so a default run lists them all. */
const DEFAULT_LIMIT = "2000";

const OPTIONS = {
  last: { type: "string", default: "10" },
  repo: { type: "string", multiple: true, default: [] },
  limit: { type: "string", default: DEFAULT_LIMIT },
  logs: { type: "string", multiple: true },
  "no-logs": { type: "boolean" },
  "run-log": { type: "string" },
  json: { type: "boolean" },
};

const PR_FIELDS = "number,title,headRefName,baseRefName,state,mergedAt,files";

const defaultGh = (args) =>
  execFileSync("gh", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });

class UsageError extends Error {}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function positiveInteger(name, text) {
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1) {
    throw new UsageError(`--${name} takes a positive whole number`);
  }
  return n;
}

/**
 * Pull requests of every repository. A failing extra repository is a problem, not the end; it and a
 * list that reached the limit leave the pull requests incomplete.
 */
function listPullRequests({ gh, repos, limit, named }) {
  const all = new Map();
  const problems = [];
  let incomplete = false;
  for (const repo of repos) {
    const queries = [[], ...named.map((ticket) => ["--search", `${ticket} in:title`])];
    let full = false;
    try {
      for (const query of queries) {
        const out = gh([
          ...["pr", "list", "--repo", repo, "--state", "all", "--limit", String(limit)],
          ...["--json", PR_FIELDS],
          ...query,
        ]);
        const listed = JSON.parse(out);
        full ||= listed.length >= limit;
        for (const pr of listed) {
          all.set(`${repo}#${pr.number}`, { ...pr, repo });
        }
      }
    } catch {
      if (repo === repos[0]) {
        throw new UsageError(`gh could not list the pull requests of ${repo}`);
      }
      incomplete = true;
      problems.push(`pull requests of ${repo}: could not be listed`);
    }
    if (full) {
      incomplete = true;
      problems.push(
        `pull requests of ${repo}: a list reached the limit of ${limit}, so older ones may not have been read (raise --limit); the numbers not from the run log are minimums and the last merged tickets may be others`,
      );
    }
  }
  return { pullRequests: [...all.values()], problems, incomplete };
}

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

/** The folders to read, or why there are none. */
function logFolders({ values, cwd, home, env }) {
  if (values["no-logs"]) {
    return { folders: [], note: "--no-logs" };
  }
  if (values.logs) {
    const folders = values.logs.map((path) => resolve(cwd, path));
    const missing = folders.find((path) => !existsSync(path) || !statSync(path).isDirectory());
    if (missing) {
      throw new UsageError("--logs takes an existing folder of session logs");
    }
    return { folders, note: "no session file in the folders given" };
  }
  let checkout;
  let worktrees;
  try {
    checkout = mainCheckout(cwd);
    worktrees = git(cwd, ["worktree", "list", "--porcelain"])
      .split("\n")
      .filter((line) => line.startsWith("worktree "))
      .map((line) => line.slice("worktree ".length).trim());
  } catch {
    return { folders: [], note: "not a git checkout, so this repository's folders are unknown" };
  }
  const projectsRoot = join(env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "projects");
  const checkouts = ownCheckouts({ mainCheckout: checkout, worktrees, home });
  return {
    folders: checkouts.logFolders(projectsRoot),
    holds: checkouts.holds,
    note: "no session of this repository on this machine",
  };
}

/**
 * The run log's events and the number of lines that do not parse; nothing where there is no log, or
 * no git checkout to find it from.
 */
function readRunLog({ path, cwd, env, config }) {
  let text = "";
  try {
    text = readFileSync(path ?? logPath({ cwd, env, config }), "utf8");
  } catch {
    return { events: [], torn: 0 };
  }
  const events = [];
  let torn = 0;
  for (const line of text.split("\n").filter((l) => l.trim())) {
    try {
      events.push(JSON.parse(line));
    } catch {
      torn += 1;
    }
  }
  return { events, torn };
}

/** Says which session files were not used. */
function leftOutProblems({ elsewhere, unconfirmed }) {
  const problems = [];
  if (elsewhere > 0) {
    problems.push(
      `${plural(elsewhere, "session file")} left out: started outside this repository's checkouts`,
    );
  }
  if (unconfirmed > 0) {
    problems.push(
      `${plural(unconfirmed, "session file")} left out: no working directory recorded, it left the checkouts, or no conversation line could be read; the tickets whose time it may overlap get minimums`,
    );
  }
  return problems;
}

function effortsIn(cwd) {
  const root = join(cwd, ".scratch");
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "triage")
    .map((entry) => entry.name);
}

function build({ argv, cwd, home, env, gh, now }) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    throw new UsageError(error.message);
  }
  const { values, positionals: named } = parsed;
  const bad = named.find((ticket) => !TICKET_ID.test(ticket));
  if (bad) {
    throw new UsageError(`not a ticket id: ${bad} (use <effort>/NN or KEY-n)`);
  }
  const count = positiveInteger("last", values.last);
  const limit = positiveInteger("limit", values.limit);

  const config = JSON.parse(readFileSync(join(cwd, "factory.config.json"), "utf8"));
  const primaryRepo = config.github.ownerRepo;
  const lane = config.lanes?.integration;
  const repos = [...new Set([primaryRepo, ...values.repo])];
  const listed = listPullRequests({ gh, repos, limit, named });
  const { problems } = listed;
  const lanes = laneBranches(config);
  const pullRequests = listed.pullRequests.filter((pr) => !lanes.has(pr.headRefName));

  const refs = ticketReferences({
    efforts: effortsIn(cwd),
    pullRequests,
    primaryRepo,
    named,
  });
  const { folders, holds, note } = logFolders({ values, cwd, home, env });
  const read = readSessions(folders, refs, { holds });
  const { sessions, copied } = settleCopies(read.sessions.map((s) => ({ ...s, of: assign(s) })));
  const { events, torn } = readRunLog({ path: values["run-log"], cwd, env, config });
  problems.push(...leftOutProblems(read.leftOut));
  const missing = listed.incomplete ? ["the pull request list is incomplete"] : [];
  if (torn > 0) {
    problems.push(`${plural(torn, "unreadable line")} in the run log; its numbers are minimums`);
  }

  const discussion = (pr) => {
    try {
      return JSON.parse(
        gh(["pr", "view", String(pr.number), "--repo", pr.repo, "--json", "comments,reviews"]),
      );
    } catch {
      return null;
    }
  };
  const chosen =
    named.length > 0 ? named : lastMergedTickets(pullRequests, { primaryRepo, lane, count });
  if (named.length === 0 && chosen.length < count) {
    problems.push(
      `only ${chosen.length} of the ${count} merged tickets asked for are among the listed pull requests`,
    );
  }
  const tickets = chosen.map((ticket) =>
    measureTicket({
      ticket,
      events,
      sessions,
      pullRequests,
      discussion,
      missing,
      leftOut: read.unconfirmed,
      tornRunLog: torn,
    }),
  );

  const times = sessions.flatMap((s) => [s.first, s.last]).filter(Boolean);
  times.sort();
  return {
    values,
    report: {
      generatedAt: now.toISOString(),
      approver: config.approver || "the approver",
      method: method({
        approver: config.approver || "the approver",
        limit,
        defaultLimit: DEFAULT_LIMIT,
        childMinutes: CHILD.minutes,
      }),
      tickets,
      coverage: coverage(tickets),
      runLog: {
        events: events.length,
        matching: events.filter((e) => chosen.includes(e.issue)).length,
      },
      logs: {
        folders: folders.length,
        sessions: sessions.length,
        from: times[0] ?? null,
        to: times.at(-1) ?? null,
        unreadableLines: [...sessions, ...read.unconfirmed].reduce(
          (sum, s) => sum + s.unreadable,
          0,
        ),
        leftOut: read.leftOut,
        note,
      },
      problems,
      apart: { ...notAttributed(sessions), copied },
    },
  };
}

/**
 * @param {{ argv: string[], cwd?: string, home?: string, env?: Record<string, string | undefined>,
 *   gh?: (args: string[]) => string, now?: Date }} input
 * @returns {{ code: number, stdout: string, stderr: string }}
 */
export function run({
  argv,
  cwd = process.cwd(),
  home = homedir(),
  env = process.env,
  gh = defaultGh,
  now = new Date(),
}) {
  try {
    const { values, report } = build({ argv, cwd, home, env, gh, now });
    const text = values.json ? JSON.stringify(report, null, 2) : renderText(report);
    return { code: 0, stdout: `${text}\n`, stderr: "" };
  } catch (error) {
    if (!(error instanceof UsageError)) {
      throw error;
    }
    return { code: 2, stdout: "", stderr: `flow-baseline: ${error.message}\n` };
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = run({ argv: process.argv.slice(2) });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

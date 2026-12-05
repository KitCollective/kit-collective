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
 *     --limit n          pull requests listed per repository (default 150)
 *     --logs dir         read session logs from this folder instead (repeatable)
 *     --no-logs          read no session logs
 *     --run-log path     the run log (default: the one scripts/run-log.mjs writes)
 *     --json             machine-readable output
 *
 * Without --logs, only log folders named after this repository are opened (its checkout, its
 * worktrees and a sibling `<repository>-private`). Exit: 0 printed, 2 usage error or `gh` unusable.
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
  lastMergedTickets,
  measureTicket,
  method,
  notAttributed,
  renderText,
  TICKET_ID,
  ticketReferences,
} from "./lib/flow-baseline.mjs";
import { ownLogFolders, readSessions } from "./lib/flow-sources.mjs";
import { logPath, mainCheckout, readEvents } from "./lib/run-log.mjs";

const OPTIONS = {
  last: { type: "string", default: "10" },
  repo: { type: "string", multiple: true, default: [] },
  limit: { type: "string", default: "150" },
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

function positiveInteger(name, text) {
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1) {
    throw new UsageError(`--${name} takes a positive whole number`);
  }
  return n;
}

/** Pull requests of every repository; a failing extra repository is a problem, not the end. */
function listPullRequests({ gh, repos, limit, named }) {
  const all = new Map();
  const problems = [];
  for (const repo of repos) {
    const queries = [[], ...named.map((ticket) => ["--search", `${ticket} in:title`])];
    try {
      for (const query of queries) {
        const out = gh([
          ...["pr", "list", "--repo", repo, "--state", "all", "--limit", String(limit)],
          ...["--json", PR_FIELDS],
          ...query,
        ]);
        for (const pr of JSON.parse(out)) {
          all.set(`${repo}#${pr.number}`, { ...pr, repo });
        }
      }
    } catch {
      if (repo === repos[0]) {
        throw new UsageError(`gh could not list the pull requests of ${repo}`);
      }
      problems.push(`pull requests of ${repo}: could not be listed`);
    }
  }
  return { pullRequests: [...all.values()], problems };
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
  const folders = ownLogFolders({ projectsRoot, mainCheckout: checkout, worktrees, home });
  return { folders, note: "no log folder of this repository on this machine" };
}

/** The run log's events; none where there is no log, or no git checkout to find it from. */
function runLogEvents({ path, cwd, env, config }) {
  try {
    return readEvents(path ?? logPath({ cwd, env, config }));
  } catch {
    return [];
  }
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
  const { pullRequests, problems } = listPullRequests({ gh, repos, limit, named });

  const refs = ticketReferences({
    efforts: effortsIn(cwd),
    pullRequests,
    primaryRepo,
    named,
  });
  const { folders, note } = logFolders({ values, cwd, home, env });
  const sessions = readSessions(folders, refs).map((s) => ({ ...s, of: assign(s) }));
  const events = runLogEvents({ path: values["run-log"], cwd, env, config });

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
    measureTicket({ ticket, events, sessions, pullRequests, discussion }),
  );

  const times = sessions.flatMap((s) => [s.first, s.last]).filter(Boolean);
  times.sort();
  return {
    values,
    report: {
      generatedAt: now.toISOString(),
      approver: config.approver || "the approver",
      method: method(config.approver || "the approver"),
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
        unreadableLines: sessions.reduce((sum, s) => sum + s.unreadable, 0),
        note,
      },
      problems,
      apart: notAttributed(sessions),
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

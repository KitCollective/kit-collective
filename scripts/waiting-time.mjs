#!/usr/bin/env node
/**
 * Prints, for seven days, every matter that waited on Nicklas, how long it waited and the median
 * (slack-bot/02). Reads only. Run it on the Mac: the kc-issue runs live in the Mac's T3.
 *
 * Usage: node scripts/waiting-time.mjs <first day YYYY-MM-DD> [--map <list.json>] [--leave-out <source>]...
 *   --leave-out  merges, questions or needs-decision: leave it out of a later week too
 *   --map  repo-boundary/13's list from old reference to issue, as {"<effort>/NN": <issue number>}
 * Exit: 0 printed, 1 a source could not be read, 2 usage.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  fileChanges,
  mergeMatter,
  needsDecisionMatters,
  oneMatterEach,
  questionMatters,
  report,
  requiredChecks,
  SOURCES,
  week,
} from "./lib/waiting-time.mjs";
import { loadPrivateHome } from "./private-home.mjs";

const USAGE =
  "Usage: node scripts/waiting-time.mjs <first day YYYY-MM-DD> [--map <list.json>] [--leave-out <source>]...";
const PAGE = 100;
/** `t3 workflow list` returns at most this many runs, so a full list may have dropped some. */
const MOST_RUNS_LISTED = 500;
const HISTORY = [
  "log",
  "--reverse",
  "--date-order",
  "--find-renames",
  "--patch",
  "--unified=100000",
  "--no-color",
  "--no-ext-diff",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--format=%x00%cI",
];
const ISSUE_EVENTS = `query($owner: String!, $name: String!, $cursor: String) {
  organization(login: $owner) { projectsV2(first: 1) { totalCount } }
  repository(owner: $owner, name: $name) {
    issues(first: 50, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        closedAt
        timelineItems(first: 100, itemTypes: [PROJECT_V2_ITEM_STATUS_CHANGED_EVENT]) {
          pageInfo { hasNextPage }
          nodes { ... on ProjectV2ItemStatusChangedEvent { createdAt previousStatus status } }
        }
      }
    }
  }
}`;

function allPages(read, path, items = (reply) => reply, enough = () => false) {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = items(
      read(`${path}${path.includes("?") ? "&" : "?"}per_page=${PAGE}&page=${page}`),
    );
    all.push(...batch);
    if (batch.length < PAGE || enough(batch)) return all;
  }
}

/** The week's merges, and the merges of pull requests a merge Question asked about. */
function readMerges({ read, config }, { from, to }, askedAbout) {
  const repo = `repos/${config.github.ownerRepo}`;
  const lane = config.lanes.integration;
  const required = requiredChecks(read(`${repo}/rules/branches/${lane}`));
  if (required.length === 0) throw new Error(`the rules of ${lane} name no required check`);
  const closed = allPages(
    read,
    `${repo}/pulls?state=closed&base=${lane}&sort=updated&direction=desc`,
    undefined,
    (batch) => Date.parse(batch.at(-1).updated_at) < from,
  );
  const merged = closed.filter((pull) => {
    const at = Date.parse(pull.merged_at);
    return at >= from && at < to;
  });
  const elsewhere = [...new Set(askedAbout.map(Number))]
    .filter((number) => !merged.some((pull) => pull.number === number))
    .map((number) => read(`${repo}/pulls/${number}`))
    .filter((pull) => pull.merged_at);
  return [...merged, ...elsewhere].map((pull) => {
    const commit = `${repo}/commits/${pull.head.sha}`;
    const runs = allPages(read, `${commit}/check-runs?filter=all`, (reply) => reply.check_runs);
    const statuses = allPages(read, `${commit}/statuses`);
    return mergeMatter(pull, required, runs, statuses);
  });
}

function readQuestions({ run }, { from }) {
  const t3 = (...args) => JSON.parse(run("t3", ["workflow", ...args, "--json"]));
  const listed = t3("list");
  if (listed.length >= MOST_RUNS_LISTED) {
    throw new Error(`T3 lists only the newest ${MOST_RUNS_LISTED} runs, so some may be missing`);
  }
  const runs = listed.filter((one) => one.workflow === "kc-issue");
  if (runs.length === 0) {
    throw new Error("this T3 has no kc-issue run at all; run this on the machine that has them");
  }
  return runs
    .filter((one) => !one.endedAt || Date.parse(one.endedAt) >= from)
    .flatMap((one) => questionMatters(t3("show", one.runId)));
}

/** The ticket history of origin's branch as the local clone holds it; nothing is fetched. */
function readHistory(run, dir, branch, folders) {
  const git = (...args) => run("git", ["-c", "core.quotepath=false", "-C", dir, ...args]);
  const tip = git("ls-remote", "origin", `refs/heads/${branch}`).split(/\s/)[0];
  if (!tip) throw new Error(`the origin of ${dir} has no ${branch}`);
  const paths = folders.map((folder) => `:(glob)${folder}/*/issues/*.md`);
  let log;
  try {
    log = git(...HISTORY, tip, "--", ...paths);
  } catch (problem) {
    throw new Error(`run git fetch in ${dir} first (${problem.message})`);
  }
  if (!log) throw new Error(`${dir} has no ticket file under ${folders.join(" or ")}`);
  return log;
}

function readIssues(run, repo) {
  const [owner, name] = repo.split("/");
  const issues = [];
  let cursor = null;
  do {
    const args = ["-f", `query=${ISSUE_EVENTS}`, "-f", `owner=${owner}`, "-f", `name=${name}`];
    if (cursor) args.push("-f", `cursor=${cursor}`);
    const { data } = JSON.parse(run("gh", ["api", "graphql", ...args]));
    // A sign-in without the right gets empty lists, not an error.
    if (data.organization.projectsV2.totalCount === 0) {
      throw new Error("this GitHub sign-in sees no Project; it needs the read:project scope");
    }
    const { nodes, pageInfo } = data.repository.issues;
    if (nodes.some((issue) => issue.timelineItems.pageInfo.hasNextPage)) {
      throw new Error("an issue has more than 100 status events");
    }
    issues.push(...nodes);
    cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor);
  return issues;
}

function readNeedsDecision({ run, config, publicDir, privateDir, readFile }, mapFile) {
  const map = mapFile ? JSON.parse(readFile(mapFile)) : {};
  if (!Object.values(map).every(Number.isInteger)) {
    throw new Error(`${mapFile} is not a list of {"<effort>/NN": <issue number>}`);
  }
  const history = [
    ["public", publicDir, config.lanes.integration, [".scratch"]],
    ["private", privateDir, config.private.branch, ["tracker", "product/specs"]],
  ];
  return needsDecisionMatters({
    changes: history.flatMap(([side, ...where]) => fileChanges(readHistory(run, ...where), side)),
    issues: readIssues(run, config.private.repo),
    map,
  });
}

export function main(argv, deps) {
  const { run, now, log, error } = deps;
  let args;
  try {
    const options = { map: { type: "string" }, "leave-out": { type: "string", multiple: true } };
    args = parseArgs({ args: argv, options, allowPositionals: true });
  } catch (problem) {
    error(`${problem.message}\n${USAGE}`);
    return 2;
  }
  const days = args.positionals.length === 1 ? week(args.positionals[0]) : null;
  const leftOut = args.values["leave-out"] ?? [];
  if (!days || !leftOut.every((source) => SOURCES.includes(source))) {
    error(USAGE);
    return 2;
  }
  const context = { ...deps, read: (path) => JSON.parse(run("gh", ["api", path])) };
  const used = SOURCES.filter((source) => !leftOut.includes(source));
  /** A source that cannot be read stops the run: an empty answer would look like no waiting. */
  const source = (name, readIt) => {
    if (!used.includes(name)) return [];
    try {
      return readIt();
    } catch (problem) {
      throw new Error(`could not read ${name}: ${problem.message}`);
    }
  };
  let matters;
  try {
    const questions = source("questions", () => readQuestions(context, days));
    const askedAbout = questions.flatMap((question) => question.pull ?? []);
    const merges = source("merges", () => readMerges(context, days, askedAbout));
    matters = [
      ...oneMatterEach(merges, questions),
      ...source("needs-decision", () => readNeedsDecision(context, args.values.map)),
    ];
  } catch (problem) {
    error(problem.message);
    return 1;
  }
  for (const line of report(matters, days, now().getTime(), used)) log(line);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  process.exitCode = main(process.argv.slice(2), {
    run: (command, args) =>
      execFileSync(command, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }),
    now: () => new Date(),
    log: (line) => console.log(line),
    error: (line) => console.error(line),
    config: JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8")),
    publicDir: resolve(root),
    privateDir: loadPrivateHome().dir,
    readFile: (path) => readFileSync(path, "utf8"),
  });
}

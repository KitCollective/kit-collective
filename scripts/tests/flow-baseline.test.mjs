import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../flow-baseline.mjs";
import { writeNodeBin } from "./offline-github.mjs";

// Every log, ticket, branch and pull request in this file is invented.

const REPO = "acme/widgets";
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "flow-baseline.mjs");

/** A temp checkout with a factory config, plus an empty home for session logs. */
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), "flow-baseline-"));
  const cwd = join(root, "widgets");
  const home = join(root, "home");
  mkdirSync(join(cwd, ".scratch", "gears"), { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(
    join(cwd, "factory.config.json"),
    JSON.stringify({
      approver: "Robin",
      github: { ownerRepo: REPO },
      lanes: { integration: "development", staging: "staging", production: "production" },
    }),
  );
  return { root, cwd, home };
}

/** A replaced `gh`: answers `pr list` and `pr view` from an invented list of pull requests. */
function fakeGh(prs = []) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    const repo = args[args.indexOf("--repo") + 1];
    const own = prs.filter((p) => (p.repo ?? REPO) === repo);
    if (args[0] === "pr" && args[1] === "list") {
      return JSON.stringify(own);
    }
    if (args[0] === "pr" && args[1] === "view") {
      const found = own.find((p) => String(p.number) === args[2]);
      return JSON.stringify({ comments: found?.comments ?? [], reviews: found?.reviews ?? [] });
    }
    throw new Error(`unexpected gh ${args.join(" ")}`);
  };
  gh.calls = calls;
  return gh;
}

const pr = (number, title, extra = {}) => ({
  number,
  title,
  headRefName: `claude/branch-${number}`,
  state: "MERGED",
  mergedAt: `2030-01-${String(number % 28 || 1).padStart(2, "0")}T10:00:00Z`,
  files: [],
  ...extra,
});

function jsonl(path, records) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${records.map((r) => JSON.stringify(r)).join("\n")}\n`);
}

/** Runs the command on the sandbox with `--json` and returns the parsed report. */
function report(box, argv, { gh = fakeGh() } = {}) {
  const result = run({ argv: [...argv, "--json"], cwd: box.cwd, home: box.home, env: {}, gh });
  assert.equal(result.code, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const only = (rep) => {
  assert.equal(rep.tickets.length, 1);
  return rep.tickets[0];
};

test("a named ticket takes rounds, tokens and stops from the run log", () => {
  const box = sandbox();
  const log = join(box.root, "run-log.jsonl");
  jsonl(log, [
    { event: "audit", issue: "ABC-7", verdict: "red", round: 1, sha: "abcdef1" },
    { event: "audit", issue: "ABC-7", verdict: "green", round: 2, sha: "abcdef2" },
    { event: "audit", issue: "ABC-8", verdict: "green", round: 1, sha: "abcdef3" },
    {
      event: "result",
      issue: "ABC-7",
      step: "engineer",
      outcome: "ready",
      tokensIn: 900,
      tokensOut: 100,
    },
    {
      event: "result",
      issue: "ABC-7",
      step: "reviewer",
      outcome: "green",
      tokensIn: 400,
      tokensOut: 50,
    },
    {
      event: "end",
      issue: "ABC-7",
      status: "Blocked",
      stoppedAt: "engineer",
      reason: "needs-human",
    },
    { event: "end", issue: "ABC-7", status: "Done", stoppedAt: "done", reason: "stopped" },
  ]);
  const ticket = only(report(box, ["ABC-7", "--run-log", log, "--no-logs"]));
  assert.equal(ticket.ticket, "ABC-7");
  assert.deepEqual([ticket.rounds.value, ticket.tokens.value, ticket.stops.value], [2, 1450, 1]);
  assert.match(ticket.rounds.source, /run log/);
  assert.match(ticket.tokens.source, /run log/);
  assert.match(ticket.stops.source, /run log/);
});

test("a ticket with no data anywhere is unknown on every number, never zero", () => {
  const box = sandbox();
  const result = run({
    argv: ["gears/09", "--no-logs", "--run-log", join(box.root, "absent.jsonl")],
    cwd: box.cwd,
    home: box.home,
    env: {},
    gh: fakeGh(),
  });
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /review rounds: unknown/);
  assert.match(result.stdout, /tokens: unknown/);
  assert.match(result.stdout, /stops for Robin: unknown/);
  assert.doesNotMatch(result.stdout, /^ {2}(review rounds|tokens|stops for Robin): 0\b/m);
});

test("a run log result without token counts makes the token sum a minimum, not a smaller total", () => {
  const box = sandbox();
  const log = join(box.root, "run-log.jsonl");
  jsonl(log, [
    {
      event: "result",
      issue: "ABC-7",
      step: "engineer",
      outcome: "ready",
      tokensIn: 900,
      tokensOut: 100,
    },
    {
      event: "result",
      issue: "ABC-7",
      step: "reviewer",
      outcome: "green",
      tokensIn: null,
      tokensOut: null,
    },
  ]);
  const ticket = only(report(box, ["ABC-7", "--run-log", log, "--no-logs"]));
  assert.deepEqual([ticket.tokens.value, ticket.tokens.atLeast], [1000, true]);
  assert.equal(ticket.rounds.value, null);
  assert.equal(ticket.stops.value, null);
});

// Invented session log records, in the shape Claude Code writes them.

/** The folder name Claude Code gives the logs of sessions started in `path`. */
const folderOf = (path) => path.replace(/[^A-Za-z0-9]/g, "-");

let nextId = 0;
const id = (prefix) => `${prefix}-${++nextId}`;

const clock = (minute) => `2030-01-01T10:${String(minute).padStart(2, "0")}:00Z`;

function says({
  tokens = [1, 0, 0, 0],
  stop = "end_turn",
  branch,
  content,
  messageId,
  at = 1,
} = {}) {
  const [input, cacheWrite, cacheRead, output] = tokens;
  return {
    type: "assistant",
    uuid: id("rec"),
    timestamp: clock(at),
    gitBranch: branch ?? "development",
    message: {
      id: messageId ?? id("msg"),
      role: "assistant",
      stop_reason: stop,
      usage: {
        input_tokens: input,
        cache_creation_input_tokens: cacheWrite,
        cache_read_input_tokens: cacheRead,
        output_tokens: output,
      },
      content: content ?? [{ type: "text", text: "CANARY reply" }],
    },
  };
}

const prompt = (text, extra = {}) => ({
  type: "user",
  uuid: id("rec"),
  timestamp: clock(1),
  gitBranch: "development",
  promptSource: "sdk",
  message: { role: "user", content: text },
  ...extra,
});

const titled = (customTitle) => ({ type: "custom-title", customTitle });

const toolUse = (name, input, useId = id("toolu")) => ({
  type: "tool_use",
  id: useId,
  name,
  input,
});

/** What makes a session a building one: it changed a file. */
const edit = () => toolUse("Edit", { file_path: "src/teeth.js" });

const toolResult = (useId, isError = false) =>
  prompt("", {
    message: {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: useId, content: "CANARY", is_error: isError }],
    },
  });

const delegation = (title, role, extra = {}, useId = undefined) =>
  toolUse(
    "mcp__t3-code__delegate_task",
    { clientRequestId: id("request"), role, title, task: `CANARY brief for ${title}`, ...extra },
    useId,
  );

/** One session file in a log folder. */
const session = (folder, records, name = id("session")) => {
  jsonl(join(folder, `${name}.jsonl`), records);
  return join(folder, name);
};

const logsOf = (box) => join(box.root, "logs");

/** The records as Claude Code writes them for a session working in `path`. */
const ranIn = (path, records) =>
  records.map((r) => (r.type === "custom-title" ? r : { ...r, cwd: path }));

/** A git checkout and a home, for the tests that let the command find the log folders itself. */
function machine() {
  const box = sandbox();
  execFileSync("git", ["init", "-q", box.cwd]);
  const main = realpathSync.native(box.cwd);
  const home = realpathSync.native(box.home);
  const projects = join(home, ".claude", "projects");
  const t3 = (project, worktree) => join(home, ".t3", "worktrees", project, worktree);
  return { box: { ...box, home }, main, home, projects, t3 };
}

const HEX = "0000aaaa0000aaaa";
const withLogs = (box, ...argv) => [...argv, "--logs", logsOf(box)];

test("by default only the log folders of this repository are read", () => {
  const box = sandbox();
  execFileSync("git", ["init", "-q", box.cwd]);
  const main = realpathSync.native(box.cwd);
  const home = realpathSync.native(box.home);
  const projects = join(home, ".claude", "projects");
  const worktree = "t3-0000aaaa-0000aaaa0000aaaa";
  const own = [
    [main, 100],
    [join(home, ".t3", "worktrees", "widgets", worktree), 20],
    [`${main}-private`, 3],
  ];
  const foreign = [
    `${main}-website`,
    join(home, ".t3", "worktrees", "widgets-shop", worktree),
    join(home, "other-project"),
  ];
  for (const [path, tokens] of [...own, ...foreign.map((path) => [path, 5_000_000])]) {
    session(
      join(projects, folderOf(path)),
      ranIn(path, [titled("gears/01: build"), says({ tokens: [tokens, 0, 0, 0] })]),
    );
  }
  const rep = report({ ...box, home }, ["gears/01"]);
  assert.equal(only(rep).tokens.value, 123);
  assert.equal(rep.logs.folders, 3);
  assert.equal(rep.logs.sessions, 3);
});

test("tokens count each model message once, with its subagents", () => {
  const box = sandbox();
  const once = says({ tokens: [1, 10, 100, 1000], messageId: "msg-repeated", content: [edit()] });
  const base = session(logsOf(box), [titled("gears/02: build"), once, { ...once, uuid: "again" }]);
  jsonl(join(base, "subagents", "agent-abc.jsonl"), [says({ tokens: [2, 20, 200, 2000] })]);
  const ticket = only(report(box, withLogs(box, "gears/02")));
  assert.deepEqual([ticket.tokens.value, ticket.tokens.atLeast], [3333, false]);
  assert.deepEqual(ticket.tokens.parts, { input: 3, cacheWrite: 30, cacheRead: 300, output: 3000 });
  assert.match(ticket.tokens.source, /1 session/);
});

test("a session that worked on several tickets is not split, and its tokens are listed apart", () => {
  const box = sandbox();
  session(logsOf(box), [
    prompt("CANARY plan the day"),
    says({ tokens: [700, 0, 0, 0], content: [delegation("gears/01: build", "implementation")] }),
    says({ tokens: [0, 0, 0, 0], content: [delegation("gears/02: build", "implementation")] }),
  ]);
  session(logsOf(box), [prompt("CANARY something unrelated"), says({ tokens: [40, 0, 0, 0] })]);
  const rep = report(box, withLogs(box, "gears/01"));
  assert.equal(only(rep).tokens.value, null);
  assert.deepEqual([rep.apart.shared.sessions, rep.apart.shared.tokens], [1, 700]);
  assert.deepEqual([rep.apart.unassigned.sessions, rep.apart.unassigned.tokens], [1, 40]);
});

test("a delegated session belongs to the task that started it, and a missing one makes a minimum", () => {
  const box = sandbox();
  const first = delegation("gears/03: build", "implementation");
  session(logsOf(box), [
    prompt("CANARY run the ticket"),
    says({ content: [first] }),
    says({ content: [delegation("gears/03: review", "review")] }),
    says({ content: [delegation("gears/04: build", "implementation")] }),
  ]);
  session(logsOf(box), [
    prompt(
      `[T3 Code: the agent in T3 thread "x" sent this message, not the user.]\n\n${first.input.task}\nSee also gears/04.`,
    ),
    says({ tokens: [55, 0, 0, 0] }),
  ]);
  const ticket = only(report(box, withLogs(box, "gears/03")));
  assert.deepEqual([ticket.tokens.value, ticket.tokens.atLeast], [55, true]);
  assert.match(ticket.tokens.source, /1 delegated task without a log/);
});

test("rounds are review tasks plus the verdict comments that are not their result", () => {
  const box = sandbox();
  const failed = id("toolu");
  const repeated = delegation("gears/05: review again", "review");
  session(logsOf(box), [
    titled("gears/05: build"),
    says({ at: 10, content: [delegation("gears/05: review", "review")] }),
    says({ at: 20, content: [repeated] }),
    says({ at: 21, content: [{ ...repeated, id: id("toolu") }] }),
    says({ at: 22, content: [delegation("gears/05: review", "review", {}, failed)] }),
    toolResult(failed, true),
    says({ at: 23, content: [delegation("gears/05: fix the review findings", "implementation")] }),
  ]);
  const gh = fakeGh([
    pr(51, "gears/05: teeth", {
      comments: [
        { createdAt: clock(5), body: "Review at `abc1234`: **red**. CANARY" },
        { createdAt: clock(15), body: "Review at `abc1235`: **green**." },
        { createdAt: clock(16), body: "Proof: the flow run is green. CANARY" },
      ],
    }),
  ]);
  const ticket = only(report(box, withLogs(box, "gears/05"), { gh }));
  assert.equal(ticket.rounds.value, 3);
  assert.match(ticket.rounds.source, /2 review tasks/);
  assert.match(ticket.rounds.source, /1 verdict .*#51/);
});

test("a ticket about review is still built by the session that changes its files", () => {
  const box = sandbox();
  const branch = "claude/gears-11-review-queue";
  session(logsOf(box), [
    titled("gears/11: build the review queue"),
    prompt("CANARY", { gitBranch: branch }),
    says({ branch, content: [edit()] }),
  ]);
  assert.equal(only(report(box, withLogs(box, "gears/11"))).stops.value, 0);
});

test("without logs, rounds come from reviews and verdict comments on the pull request", () => {
  const box = sandbox();
  const gh = fakeGh([
    pr(61, "gears/06: axle", {
      comments: [{ createdAt: clock(1), body: "## Review round 2: pass" }],
      reviews: [{ submittedAt: clock(2), state: "CHANGES_REQUESTED", body: "" }],
    }),
  ]);
  const ticket = only(report(box, ["gears/06", "--no-logs"], { gh }));
  assert.deepEqual([ticket.rounds.value, ticket.rounds.atLeast], [2, true]);
  assert.match(ticket.rounds.source, /pull request/);
});

test("stops are questions, secret cards and messages typed after the run had ended its turn", () => {
  const box = sandbox();
  const typed = "CANARY go on";
  session(logsOf(box), [
    titled("gears/07: build"),
    prompt("CANARY build the ticket"),
    says({ stop: "tool_use", content: [edit()] }),
    says({
      stop: "tool_use",
      content: [toolUse("AskUserQuestion", { questions: [{ question: "CANARY" }] })],
    }),
    says({
      stop: "tool_use",
      content: [toolUse("mcp__t3-code__request_secret", { label: "CANARY" })],
    }),
    prompt("CANARY sent while the run was still working"),
    says(),
    prompt(typed),
    says(),
    prompt('[T3 Code: the agent in T3 thread "x" sent this message, not the user.]'),
    says(),
    prompt("Update on pull request CANARY"),
    says(),
    prompt("Delegated task CANARY"),
    says(),
    prompt("<task-notification>CANARY</task-notification>", { promptSource: "system" }),
    says(),
    prompt("CANARY harness note", { isMeta: true }),
    says(),
    prompt("This session is being continued CANARY", { isCompactSummary: true }),
  ]);
  const ticket = only(report(box, withLogs(box, "gears/07")));
  assert.deepEqual([ticket.stops.value, ticket.stops.atLeast], [3, false]);
  assert.deepEqual(ticket.stops.parts, { questions: 1, secrets: 1, replies: 1 });
});

test("the notice that a watched pull request closed is not a reply, a person's message about one is", () => {
  const box = sandbox();
  session(logsOf(box), [
    titled("gears/07: build"),
    prompt("CANARY build the ticket"),
    says({ content: [edit()] }),
    prompt(
      "Pull request #5 (https://github.com/acme/widgets/pull/5) was merged into development by robin as abc1234, so T3 Code stopped watching it.",
    ),
    says(),
    prompt("Pull request #5 looks wrong CANARY"),
  ]);
  const ticket = only(report(box, withLogs(box, "gears/07")));
  assert.equal(ticket.stops.parts.replies, 1);
});

test("zero stops is printed only when the building run was observed whole", () => {
  const box = sandbox();
  session(logsOf(box), [titled("gears/08: build"), prompt("CANARY"), says({ content: [edit()] })]);
  session(logsOf(box), [titled("Review gears/09"), prompt("CANARY"), says({ content: [edit()] })]);
  session(logsOf(box), [titled("gears/10: look"), prompt("CANARY"), says()]);
  const rep = report(box, withLogs(box, "gears/08", "gears/09", "gears/10"));
  assert.deepEqual(
    rep.tickets.map((t) => t.stops.value),
    [0, null, null],
  );
});

test("in a shared session a question counts for the one ticket it names, and replies are listed apart", () => {
  const box = sandbox();
  session(logsOf(box), [
    prompt("CANARY"),
    says({ content: [delegation("gears/01: build", "implementation")] }),
    says({ content: [delegation("gears/02: build", "implementation")] }),
    prompt("CANARY yes"),
    says({
      stop: "tool_use",
      content: [
        toolUse("AskUserQuestion", { questions: [{ question: "Merge gears/01? CANARY" }] }),
      ],
    }),
    says({
      stop: "tool_use",
      content: [
        toolUse("AskUserQuestion", { questions: [{ question: "gears/01 or gears/02 first?" }] }),
      ],
    }),
  ]);
  const rep = report(box, withLogs(box, "gears/01"));
  assert.deepEqual([only(rep).stops.value, only(rep).stops.atLeast], [1, true]);
  assert.deepEqual([rep.apart.shared.questions, rep.apart.shared.replies], [1, 1]);
});

test("the baseline takes the last merged tickets and says how many had data", () => {
  const box = sandbox();
  session(logsOf(box), [titled("gears/03: build"), says({ tokens: [9, 0, 0, 0] })]);
  const gh = fakeGh([
    pr(11, "gears/01: first"),
    pr(12, "Teeth are cut", {
      files: [{ path: ".scratch/gears/issues/02-teeth.md" }, { path: "src/teeth.js" }],
    }),
    pr(13, "gears/03: third"),
    pr(14, "gears: plan two tickets", {
      files: [
        { path: ".scratch/gears/issues/04-oil.md" },
        { path: ".scratch/gears/issues/05-rust.md" },
      ],
    }),
    pr(15, "Reword one ticket", { files: [{ path: ".scratch/gears/issues/06-paint.md" }] }),
    pr(16, "gears/07: still open", { state: "OPEN", mergedAt: null }),
    pr(2, "cogs/01: kept elsewhere", {
      repo: "acme/widgets-notes",
      mergedAt: "2030-02-01T10:00:00Z",
    }),
  ]);
  const rep = report(box, withLogs(box, "--last", "3", "--repo", "acme/widgets-notes"), { gh });
  assert.deepEqual(
    rep.tickets.map((t) => t.ticket),
    ["cogs/01", "gears/03", "gears/02"],
  );
  assert.deepEqual(rep.coverage, { tickets: 3, withAny: 1, rounds: 0, tokens: 1, stops: 0 });
});

test("a wrong ticket id, option or log folder is a usage error that reads nothing", () => {
  const box = sandbox();
  for (const argv of [["gears-1"], ["--last", "0"], ["--nope"], ["--logs", "absent"]]) {
    const gh = fakeGh();
    const result = run({ argv, cwd: box.cwd, home: box.home, env: {}, gh });
    assert.equal(result.code, 2, argv.join(" "));
    assert.match(result.stderr, /^flow-baseline: /);
    assert.equal(result.stdout, "");
  }
});

test("the command runs on one named ticket from a shell, through the gh on PATH", {
  skip: process.platform === "win32" && "a shell fake of gh cannot be executed on Windows",
}, () => {
  const box = sandbox();
  const bin = join(box.root, "bin");
  mkdirSync(bin);
  writeNodeBin(
    bin,
    "gh",
    `process.stdout.write(process.argv[3] === "list" ? "[]" : '{"comments":[],"reviews":[]}');`,
  );
  const result = spawnSync(process.execPath, [CLI, "gears/09", "--no-logs"], {
    cwd: box.cwd,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^gears\/09$/m);
  assert.match(result.stdout, /tokens: unknown/);
});

test("the output states its method and carries no text from a log or a comment", () => {
  const box = sandbox();
  session(logsOf(box), [
    titled("gears/05: build CANARY"),
    prompt("CANARY"),
    says({ content: [delegation("gears/05: review CANARY", "review")] }),
    prompt("CANARY"),
  ]);
  const gh = fakeGh([
    pr(51, "gears/05: CANARY", { comments: [{ createdAt: clock(1), body: "Review: red CANARY" }] }),
  ]);
  for (const extra of [[], ["--json"]]) {
    const result = run({
      argv: withLogs(box, "gears/05", ...extra),
      cwd: box.cwd,
      home: box.home,
      env: {},
      gh,
    });
    assert.equal(result.code, 0, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /CANARY/);
    assert.match(result.stdout, /A round is/);
    assert.match(result.stdout, /A stop is/);
    assert.match(result.stdout, /unknown/);
  }
});

// Review round 1 of the pull request: one test per finding.

test("another project whose name only looks like a worktree of this one is not opened", () => {
  const { box, main, projects, t3 } = machine();
  const own = [
    main,
    t3("widgets", `claude-gears-01-teeth-${HEX}`),
    t3("widgets-private", `codex-gears-01-oil-${HEX}`),
  ];
  const foreign = [
    t3("widgets-claude", `t3-0000aaaa-${HEX}`),
    t3("widgets-codex-bridge", `t3-0000aaaa-${HEX}`),
    t3("widgets-private-claude", `t3-0000aaaa-${HEX}`),
    t3("widgets-claude", `claude-gears-01-${HEX}`),
  ];
  for (const path of own) {
    session(join(projects, folderOf(path)), ranIn(path, [titled("gears/01: build"), says()]));
  }
  for (const path of foreign) {
    session(
      join(projects, folderOf(path)),
      ranIn(path, [titled("gears/01: build"), says({ tokens: [5000, 0, 0, 0] })]),
    );
  }
  const rep = report(box, ["gears/01"]);
  assert.equal(rep.logs.folders, 3);
  assert.equal(only(rep).tokens.value, 3);
});

test("a session whose working directory is not one of this repository's checkouts is not used", () => {
  const { box, main, projects, t3 } = machine();
  // Both encode to the folder name of an own checkout or worktree.
  const lookalikes = [
    [`${main}-private`, `${main}_private`],
    [t3("widgets", `claude-gears-01-${HEX}`), t3("widgets-claude", `gears-01-${HEX}`)],
  ];
  session(
    join(projects, folderOf(main)),
    ranIn(main, [titled("gears/01: build"), says({ content: [edit()] })]),
  );
  for (const [folder, ranAt] of lookalikes) {
    session(
      join(projects, folderOf(folder)),
      ranIn(ranAt, [
        titled("gears/01: build"),
        prompt("CANARY"),
        says({ tokens: [5000, 0, 0, 0] }),
        prompt("CANARY go on"),
      ]),
    );
  }
  const rep = report(box, ["gears/01"]);
  const ticket = only(rep);
  assert.deepEqual([ticket.tokens.value, ticket.tokens.atLeast], [1, false]);
  assert.equal(rep.logs.sessions, 1);
  assert.equal(rep.logs.leftOut.elsewhere, 2);
});

test("a session that left the checkouts or records no working directory is left out and said", () => {
  const { box, main, home, projects } = machine();
  const folder = join(projects, folderOf(main));
  session(folder, ranIn(main, [titled("gears/01: build"), says({ content: [edit()] })]));
  session(folder, [
    ...ranIn(main, [titled("gears/01: build"), says({ tokens: [500, 0, 0, 0] })]),
    ...ranIn(join(home, "other-project"), [says({ tokens: [500, 0, 0, 0] })]),
  ]);
  session(folder, [titled("gears/01: build"), says({ tokens: [700, 0, 0, 0] })]);
  const rep = report(box, ["gears/01"]);
  const ticket = only(rep);
  assert.deepEqual([ticket.tokens.value, ticket.tokens.atLeast], [1, true]);
  assert.equal(ticket.stops.value, null);
  assert.deepEqual(rep.logs.leftOut, { elsewhere: 0, unconfirmed: 2 });
  assert.match(rep.problems.join("\n"), /2 session files left out/);
});

/** An owner session that builds a ticket, and the session its delegated review ran in. */
function reviewed(box, ticket, { requestId, title, task, child = true, tokens = 100 }) {
  const call = delegation(title ?? `${ticket}: review`, "review", {
    ...(requestId && { clientRequestId: requestId }),
    ...(task && { task }),
  });
  session(logsOf(box), [
    titled(`${ticket}: build`),
    prompt("CANARY"),
    says({ content: [edit()] }),
    says({ at: 2, content: [call] }),
  ]);
  if (child) {
    session(logsOf(box), [
      titled(call.input.title),
      prompt(`[T3 Code: another agent sent this.]\n\n${call.input.task}`, { timestamp: clock(3) }),
      says({ at: 4, tokens: [tokens, 0, 0, 0] }),
    ]);
  }
  return call;
}

test("a request id used again in another session is another review", () => {
  const box = sandbox();
  reviewed(box, "gears/01", { requestId: "review-1", tokens: 100 });
  reviewed(box, "gears/02", { requestId: "review-1", tokens: 200 });
  const rep = report(box, withLogs(box, "gears/01", "gears/02"));
  assert.deepEqual(
    rep.tickets.map((t) => [t.rounds.value, t.rounds.atLeast, t.tokens.value, t.tokens.atLeast]),
    [
      [1, false, 102, false],
      [1, false, 202, false],
    ],
  );
});

test("a call copied into a resumed session is one review", () => {
  const box = sandbox();
  const records = [titled("gears/01: build"), says({ content: [delegation("Review", "review")] })];
  session(logsOf(box), records);
  session(logsOf(box), records);
  assert.equal(only(report(box, withLogs(box, "gears/01"))).rounds.value, 1);
});

test("a review that names no ticket is the delegating session's, with its log or as a minimum", () => {
  const box = sandbox();
  const nameless = { title: "Second look", task: "CANARY please read my whole diff with care" };
  reviewed(box, "gears/01", { ...nameless, tokens: 300 });
  reviewed(box, "gears/02", {
    title: "Third look",
    task: "CANARY please read the other diff with care",
    child: false,
  });
  const [one, two] = report(box, withLogs(box, "gears/01", "gears/02")).tickets;
  assert.deepEqual([one.rounds.value, one.tokens.value, one.stops.value], [1, 302, 0]);
  assert.deepEqual([two.rounds.value, two.tokens.atLeast, two.stops.value], [1, true, null]);
});

test("without a whole run in the logs, rounds are a minimum", () => {
  const box = sandbox();
  const gh = fakeGh([
    pr(21, "gears/01: teeth", { comments: [{ createdAt: clock(9), body: "Review: green" }] }),
  ]);
  for (const argv of [["gears/01", "--no-logs"], withLogs(box, "gears/01")]) {
    mkdirSync(logsOf(box), { recursive: true });
    const { rounds } = only(report(box, argv, { gh }));
    assert.deepEqual([rounds.value, rounds.atLeast], [1, true]);
    assert.match(rounds.source, /no session of this ticket/);
  }
  session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  const { rounds } = only(report(box, withLogs(box, "gears/01"), { gh }));
  assert.deepEqual([rounds.value, rounds.atLeast], [1, false]);
});

test("a torn line in a ticket's session or subagent makes its numbers minimums", () => {
  const box = sandbox();
  const one = session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  appendFileSync(`${one}.jsonl`, '{"type":"assist\n');
  const two = session(logsOf(box), [titled("gears/02: build"), says({ content: [edit()] })]);
  jsonl(join(two, "subagents", "agent-a.jsonl"), [says()]);
  appendFileSync(join(two, "subagents", "agent-a.jsonl"), '{"type":"assist\n');
  const rep = report(box, withLogs(box, "gears/01", "gears/02"));
  for (const t of rep.tickets) {
    assert.deepEqual([t.tokens.atLeast, t.stops.value], [true, null], t.ticket);
    assert.match(t.tokens.source, /1 unreadable line/);
  }
});

test("a run log with a missing token side, an open run or a torn line gives minimums", () => {
  const box = sandbox();
  const result = (issue, tokensOut) => ({
    event: "result",
    issue,
    step: "engineer",
    outcome: "ready",
    tokensIn: 900,
    tokensOut,
  });
  const end = (issue, reason = "stopped") => ({
    event: "end",
    issue,
    status: "Done",
    stoppedAt: "done",
    reason,
  });
  const start = (issue) => ({ event: "start", issue });
  const audit = (issue) => ({ event: "audit", issue, verdict: "green", round: 1, sha: "abcdef1" });
  const log = join(box.root, "run-log.jsonl");
  jsonl(log, [
    start("ABC-1"),
    result("ABC-1", null),
    end("ABC-1"),
    start("ABC-2"),
    audit("ABC-2"),
    result("ABC-2", 100),
    end("ABC-2"),
    start("ABC-2"),
    start("ABC-3"),
    end("ABC-3", "needs-human"),
    start("ABC-3"),
  ]);
  const argv = ["ABC-1", "ABC-2", "ABC-3", "--run-log", log, "--no-logs"];
  const [one, two, three] = report(box, argv).tickets;
  assert.deepEqual([one.tokens.value, one.tokens.atLeast, one.stops.value], [900, true, 0]);
  assert.deepEqual([two.rounds.atLeast, two.tokens.atLeast, two.stops.value], [true, true, null]);
  assert.deepEqual([three.stops.value, three.stops.atLeast], [1, true]);
  appendFileSync(log, '{"event":"au\n');
  const torn = report(box, argv);
  assert.deepEqual([torn.tickets[0].tokens.atLeast, torn.tickets[0].stops.value], [true, null]);
  assert.match(torn.problems.join("\n"), /1 unreadable line in the run log/);
});

test("two reviews whose briefs share an opening do not swap sessions", () => {
  const box = sandbox();
  const opening = `CANARY ${"read the rules before you start. ".repeat(10)}`;
  reviewed(box, "gears/01", { task: `${opening} Then look at the teeth.`, child: false });
  reviewed(box, "gears/02", { task: `${opening} Then look at the axle.`, tokens: 7000 });
  const [one, two] = report(box, withLogs(box, "gears/01", "gears/02")).tickets;
  assert.deepEqual([one.tokens.value, one.tokens.atLeast], [2, true]);
  assert.deepEqual([two.tokens.value, two.tokens.atLeast], [7002, false]);
});

test("one session that fits two tickets' identical tasks is added to neither", () => {
  const box = sandbox();
  const same = { title: "Review", task: "CANARY read the whole diff and report back" };
  reviewed(box, "gears/01", { ...same, child: false });
  reviewed(box, "gears/02", { ...same, tokens: 7000 });
  const rep = report(box, withLogs(box, "gears/01", "gears/02"));
  for (const t of rep.tickets) {
    assert.deepEqual([t.tokens.value, t.tokens.atLeast, t.stops.value], [2, true, null], t.ticket);
  }
  assert.equal(rep.apart.shared.tokens, 7000);
});

test("a session that began before the call, long after it, or under another title is not its log", () => {
  for (const [minute, title] of [
    [1, "gears/01: review"],
    [40, "gears/01: review"],
    [3, "Something else"],
  ]) {
    const box = sandbox();
    const call = delegation("gears/01: review", "review");
    session(logsOf(box), [titled("gears/01: build"), says({ at: 2, content: [edit(), call] })]);
    session(logsOf(box), [
      titled(title),
      prompt(call.input.task, { timestamp: clock(minute) }),
      says({ at: minute, tokens: [7000, 0, 0, 0] }),
    ]);
    const { tokens } = only(report(box, withLogs(box, "gears/01")));
    assert.equal(tokens.atLeast, true, `${minute} ${title}`);
    assert.match(tokens.source, /1 delegated task without a log/);
  }
});

test("a review brief that also names a neighbouring ticket is counted for neither", () => {
  const box = sandbox();
  reviewed(box, "gears/01", {
    title: "Look at the parser",
    task: "CANARY review gears/01, and leave gears/02 alone",
    child: false,
  });
  const rep = report(box, withLogs(box, "gears/01", "gears/02"));
  const [one, two] = rep.tickets;
  assert.deepEqual([one.rounds.value, two.rounds.value], [null, null]);
  assert.deepEqual([one.tokens.value, one.tokens.atLeast], [2, true]);
  assert.match(one.tokens.source, /1 delegated task that could be another ticket's/);
  assert.equal(rep.apart.shared.sessions, 0);
});

test("a task without a role is a review only when its title starts as one", () => {
  const box = sandbox();
  const call = (title) => delegation(title, undefined);
  session(logsOf(box), [
    titled("gears/01: build"),
    says({ content: [edit(), call("gears/01: fix the review findings")] }),
    says({ content: [call("gears/01: review")] }),
  ]);
  session(logsOf(box), [
    titled("gears/02: build"),
    says({ content: [edit(), call("gears/02: the second review")] }),
    says({ content: [call("Review gears/02")] }),
  ]);
  const [one, two] = report(box, withLogs(box, "gears/01", "gears/02")).tickets;
  assert.equal(one.rounds.value, 1);
  assert.deepEqual([two.rounds.value, two.rounds.atLeast], [1, true]);
  assert.match(two.rounds.source, /1 task without a role/);
});

test("a task delegated by a subagent is counted too", () => {
  const box = sandbox();
  const base = session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  jsonl(join(base, "subagents", "agent-a.jsonl"), [
    says({ content: [delegation("gears/01: review", "review")] }),
  ]);
  assert.equal(only(report(box, withLogs(box, "gears/01"))).rounds.value, 1);
});

test("a pull request list that reaches the limit is said and makes numbers minimums", () => {
  const box = sandbox();
  session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  const gh = fakeGh([
    pr(31, "gears/01: teeth", { comments: [{ createdAt: clock(9), body: "Review: green" }] }),
    pr(32, "gears/02: axle"),
  ]);
  const rep = report(box, withLogs(box, "gears/01", "--limit", "2"), { gh });
  const ticket = only(rep);
  assert.deepEqual(
    [ticket.rounds.atLeast, ticket.tokens.atLeast, ticket.stops.value],
    [true, true, null],
  );
  assert.match(rep.problems.join("\n"), /acme\/widgets.*limit of 2/);
  const whole = only(report(box, withLogs(box, "gears/01", "--limit", "3"), { gh }));
  assert.deepEqual([whole.tokens.atLeast, whole.stops.value], [false, 0]);
});

test("a slash command or shell command typed after the run ended its turn is a stop", () => {
  const box = sandbox();
  const caveat = () =>
    prompt("<local-command-caveat>CANARY</local-command-caveat>", { isMeta: true });
  session(logsOf(box), [
    titled("gears/01: build"),
    prompt("CANARY"),
    says({ content: [edit()] }),
    prompt("<command-message>land</command-message>\n<command-name>/land</command-name>"),
    says(),
    caveat(),
    prompt("<command-name>/model</command-name>"),
    prompt("<local-command-stdout>CANARY</local-command-stdout>"),
    says(),
    caveat(),
    prompt("<bash-input>ls</bash-input>"),
    prompt("<bash-stdout>CANARY</bash-stdout>"),
  ]);
  assert.equal(only(report(box, withLogs(box, "gears/01"))).stops.parts.replies, 3);
});

test("a promotion from a lane branch claims no session on that branch", () => {
  const box = sandbox();
  session(logsOf(box), [prompt("CANARY"), says({ tokens: [900, 0, 0, 0] })]);
  const gh = fakeGh([
    pr(41, "gears/09: promote", { headRefName: "development", baseRefName: "staging" }),
    pr(42, "Promotion", {
      headRefName: "staging",
      baseRefName: "production",
      files: [{ path: ".scratch/gears/issues/08-oil.md" }, { path: "src/oil.js" }],
    }),
  ]);
  const rep = report(box, withLogs(box, "gears/09", "gears/08"), { gh });
  assert.deepEqual(
    rep.tickets.map((t) => [t.tokens.value, t.pullRequests.length]),
    [
      [null, 0],
      [null, 0],
    ],
  );
  assert.equal(rep.apart.unassigned.tokens, 900);
});

test("a message copied into another session is counted once, or for neither of two tickets", () => {
  const box = sandbox();
  const copied = says({ tokens: [500, 0, 0, 0], content: [edit()] });
  session(logsOf(box), [titled("gears/01: build"), copied]);
  session(logsOf(box), [titled("gears/01: build, resumed"), copied, says()]);
  const moved = says({ tokens: [800, 0, 0, 0], content: [edit()] });
  session(logsOf(box), [titled("gears/02: build"), moved, says()]);
  session(logsOf(box), [titled("gears/03: build"), moved, says({ content: [edit()] })]);
  session(logsOf(box), [prompt("CANARY"), moved]);
  const rep = report(box, withLogs(box, "gears/01", "gears/02", "gears/03"));
  assert.deepEqual(
    rep.tickets.map((t) => [t.tokens.value, t.tokens.atLeast]),
    [
      [501, false],
      [1, true],
      [1, true],
    ],
  );
  assert.deepEqual([rep.apart.unassigned.tokens, rep.apart.copied.messages], [0, 1]);
  assert.equal(rep.apart.copied.tokens, 800);
});

test("the method states the limits the numbers rest on", () => {
  const box = sandbox();
  const text = report(box, ["gears/01", "--no-logs"]).method.join("\n");
  for (const claim of [
    /--limit/,
    /slash command/,
    /interrupted/,
    /whole brief/,
    /10 minutes/,
    /working directory/,
    /--logs/,
    /another machine/,
  ]) {
    assert.match(text, claim);
  }
});

test("a nameless review is the ticket's when only the delegating session's other task names it", () => {
  const box = sandbox();
  session(logsOf(box), [
    prompt("CANARY"),
    says({ content: [delegation("gears/01: build", "implementation")] }),
    says({
      content: [
        delegation("Second look", "review", { task: "CANARY read the whole diff with care" }),
      ],
    }),
  ]);
  const { rounds } = only(report(box, withLogs(box, "gears/01")));
  assert.deepEqual([rounds.value, rounds.atLeast], [1, true]);
});

test("a session tied to a ticket only by a link, that also linked other work, is not the ticket's alone", () => {
  const box = sandbox();
  const link = (prNumber) => ({ type: "pr-link", prNumber, prRepository: REPO });
  const gh = fakeGh([pr(31, "gears/01: teeth"), pr(32, "gears/02: axle"), pr(33, "Tidy the shed")]);
  session(logsOf(box), [
    prompt("CANARY"),
    link(31),
    link(33),
    says({ tokens: [900, 0, 0, 0], content: [edit()] }),
    prompt("CANARY"),
  ]);
  session(logsOf(box), [prompt("CANARY"), link(32), says({ content: [edit()] })]);
  const rep = report(box, withLogs(box, "gears/01", "gears/02"), { gh });
  const [one, two] = rep.tickets;
  assert.deepEqual([one.tokens.value, one.stops.value], [null, null]);
  assert.match(one.tokens.source, /1 shared session not added/);
  assert.deepEqual([two.tokens.value, two.tokens.atLeast], [1, false]);
  assert.equal(rep.apart.shared.tokens, 900);
});

// Review round 2 of the pull request: one test per finding.

const editOf = (path) => toolUse("Edit", { file_path: path });
const linked = (prNumber) => ({ type: "pr-link", prNumber, prRepository: REPO });

test("a pull request that only writes tickets builds nothing", () => {
  const box = sandbox();
  const branch = "claude/gears-09-ticket";
  const ticketFile = ".scratch/gears/issues/09-x.md";
  const planning = pr(91, "gears/09: write the ticket", {
    headRefName: branch,
    files: [{ path: ticketFile }],
    comments: [{ createdAt: clock(9), body: "Review: green" }],
  });
  session(logsOf(box), [
    titled("gears/09: write the ticket"),
    prompt("CANARY", { gitBranch: branch }),
    linked(91),
    says({ branch, tokens: [9000, 0, 0, 0], content: [editOf(ticketFile)] }),
  ]);
  const gh = fakeGh([
    planning,
    pr(92, "gears/08: the guide", { files: [{ path: "docs/guide.md" }] }),
  ]);
  const named = only(report(box, withLogs(box, "gears/09"), { gh }));
  assert.deepEqual(
    [named.pullRequests, named.rounds.value, named.tokens.value, named.stops.value],
    [[], null, null, null],
  );
  assert.deepEqual(
    report(box, withLogs(box), { gh }).tickets.map((t) => t.ticket),
    ["gears/08"],
  );

  session(logsOf(box), [titled("gears/09: build"), says({ content: [edit()] })]);
  const built = only(
    report(box, withLogs(box, "gears/09"), { gh: fakeGh([planning, pr(93, "gears/09: build")]) }),
  );
  assert.deepEqual(built.pullRequests, [`${REPO}#93`]);
  assert.deepEqual([built.tokens.value, built.tokens.atLeast, built.stops.value], [1, false, 0]);
  assert.equal(built.rounds.value, null);
});

test("a session that only wrote ticket files is not a building session", () => {
  const box = sandbox();
  session(logsOf(box), [
    titled("gears/09: write the ticket"),
    says({ content: [editOf("/work/widgets/.scratch/gears/issues/09-x.md")] }),
    says({ content: [editOf("/work/widgets-private/tracker/gears/issues/09-x.md")] }),
  ]);
  const ticket = only(report(box, withLogs(box, "gears/09")));
  assert.deepEqual([ticket.tokens.atLeast, ticket.stops.value], [true, null]);
  assert.match(ticket.tokens.source, /no building session/);
});

test("a run log with an unanswered spawn, an empty result or no result gives minimums", () => {
  const box = sandbox();
  const start = (issue) => ({ event: "start", issue });
  const audit = (issue) => ({ event: "audit", issue, verdict: "green", round: 1, sha: "abcdef1" });
  const spawn = (issue, step) => ({ event: "spawn", issue, step });
  const result = (issue, tokensIn, tokensOut) => ({
    event: "result",
    issue,
    step: "engineer",
    outcome: "ready",
    tokensIn,
    tokensOut,
  });
  const end = (issue) => ({
    event: "end",
    issue,
    status: "Done",
    stoppedAt: "done",
    reason: "stopped",
  });
  const log = join(box.root, "run-log.jsonl");
  jsonl(log, [
    start("ABC-4"),
    spawn("ABC-4", "engineer"),
    spawn("ABC-4", "reviewer"),
    result("ABC-4", 900, 100),
    audit("ABC-4"),
    end("ABC-4"),
    start("ABC-5"),
    result("ABC-5", 900, 100),
    result("ABC-5", null, null),
    audit("ABC-5"),
    end("ABC-5"),
    start("ABC-6"),
    audit("ABC-6"),
    end("ABC-6"),
  ]);
  const argv = ["ABC-4", "ABC-5", "ABC-6", "--run-log", log, "--no-logs"];
  const [four, five, six] = report(box, argv).tickets;
  for (const t of [four, five, six]) {
    assert.deepEqual([t.rounds.value, t.rounds.atLeast, t.stops.value], [1, true, null], t.ticket);
  }
  assert.deepEqual(
    [four.tokens.atLeast, five.tokens.atLeast, six.tokens.value],
    [true, true, null],
  );
});

test("a question or secret card raised in a subagent is a stop", () => {
  const box = sandbox();
  const base = session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  jsonl(join(base, "subagents", "agent-a.jsonl"), [
    says({ content: [toolUse("AskUserQuestion", { questions: [] })] }),
    says({ content: [toolUse("mcp__t3-code__request_secret", { label: "CANARY" })] }),
  ]);
  const { stops } = only(report(box, withLogs(box, "gears/01")));
  assert.deepEqual([stops.value, stops.parts.questions, stops.parts.secrets], [2, 1, 1]);
});

/** The records moved to another day. */
const on = (day, records) =>
  records.map((r) =>
    r.timestamp ? { ...r, timestamp: r.timestamp.replace("2030-01-01", day) } : r,
  );

test("a left-out session only touches the tickets whose time it overlaps", () => {
  for (const [stray, atLeast] of [
    [(records) => on("2029-06-01", records), false],
    [(records) => on("2030-03-01", records), false],
    [(records) => on("2030-01-05", records), true],
    [(records) => records.map(({ timestamp, ...rest }) => rest), true],
  ]) {
    const { box, main, projects } = machine();
    const folder = join(projects, folderOf(main));
    session(folder, ranIn(main, [titled("gears/01: build"), says({ content: [edit()] })]));
    // No working directory: whose it was cannot be confirmed.
    session(folder, stray([prompt("CANARY"), says()]));
    const gh = fakeGh([pr(11, "gears/01: teeth")]);
    const rep = report(box, ["gears/01"], { gh });
    assert.equal(only(rep).tokens.atLeast, atLeast, String(stray));
    assert.equal(rep.logs.leftOut.unconfirmed, 1);
    assert.match(rep.problems.join("\n"), /1 session file left out/);
  }
});

test("without a merge a ticket's span is unknown, so every left-out session overlaps it", () => {
  const { box, main, projects } = machine();
  const folder = join(projects, folderOf(main));
  session(folder, ranIn(main, [titled("gears/01: build"), says({ content: [edit()] })]));
  session(folder, on("2029-06-01", [prompt("CANARY"), says()]));
  const gh = fakeGh([pr(11, "gears/01: teeth", { state: "OPEN", mergedAt: null })]);
  assert.equal(only(report(box, ["gears/01"], { gh })).tokens.atLeast, true);
});

test("a session file whose conversation lines are all torn is counted, said and downgrades", () => {
  const { box, main, projects } = machine();
  const folder = join(projects, folderOf(main));
  session(folder, ranIn(main, [titled("gears/01: build"), says({ content: [edit()] })]));
  const torn = session(folder, [titled("gears/01: build")]);
  appendFileSync(`${torn}.jsonl`, '{"type":"user\n{"type":"assist\n');
  const byHand = logsOf(box);
  session(byHand, [titled("gears/01: build"), says({ content: [edit()] })]);
  appendFileSync(`${session(byHand, [titled("x")])}.jsonl`, '{"type":"assist\n');
  for (const [argv, lines] of [
    [["gears/01"], 2],
    [["gears/01", "--logs", byHand], 1],
  ]) {
    const rep = report(box, argv);
    assert.deepEqual([only(rep).tokens.atLeast, only(rep).stops.value], [true, null]);
    assert.equal(rep.logs.unreadableLines, lines);
    assert.match(rep.problems.join("\n"), /1 session file left out/);
  }
});

test("the default limit covers a repository with many pull requests", () => {
  const box = sandbox();
  session(logsOf(box), [titled("gears/01: build"), says({ content: [edit()] })]);
  const many = Array.from({ length: 900 }, (_, i) => pr(100 + i, `Chore ${i}`));
  const gh = fakeGh([pr(11, "gears/01: teeth"), ...many]);
  const rep = report(box, withLogs(box, "gears/01"), { gh });
  assert.deepEqual(rep.problems, []);
  assert.equal(only(rep).stops.value, 0);
  const list = gh.calls.find((args) => args[1] === "list");
  assert.ok(Number(list[list.indexOf("--limit") + 1]) >= 2000);
});

test("a verdict is a review task's posted result only when it follows closely", () => {
  for (const [createdAt, rounds, atLeast] of [
    [clock(30), 1, false],
    ["2030-01-01T13:00:00Z", 1, true],
    ["2030-03-01T10:00:00Z", 2, false],
  ]) {
    const box = sandbox();
    reviewed(box, "gears/01", {});
    const gh = fakeGh([
      pr(11, "gears/01: teeth", { comments: [{ createdAt, body: "Review: red" }] }),
    ]);
    const ticket = only(report(box, withLogs(box, "gears/01"), { gh }));
    assert.deepEqual([ticket.rounds.value, ticket.rounds.atLeast], [rounds, atLeast], createdAt);
  }
});

test("the method promises no more than the code does", () => {
  const box = sandbox();
  const text = report(box, ["gears/01", "--no-logs"]).method.join("\n");
  for (const claim of [
    /only write under \.scratch\/ or tracker\//,
    /default 2000/,
    /subagent/,
    /overlap/,
    /an hour/,
    /not proof/,
  ]) {
    assert.match(text, claim);
  }
  assert.doesNotMatch(text, /whole as far as/);
});

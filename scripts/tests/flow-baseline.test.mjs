import "./offline-github.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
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
      lanes: { integration: "development" },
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
    session(join(projects, folderOf(path)), [
      titled("gears/01: build"),
      says({ tokens: [tokens, 0, 0, 0] }),
    ]);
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
  assert.equal(ticket.rounds.value, 2);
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

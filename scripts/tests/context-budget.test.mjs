import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  estimateTokens,
  extractSections,
  findSessionLogs,
  formatReport,
  isProjectDirectory,
  measureCases,
  readSessions,
} from "../lib/context-budget.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "context-budget.mjs");

const CASES = [
  {
    id: "ui",
    title: "Mobile UI ticket",
    documents: [
      { path: "AGENTS.md", why: "session start" },
      {
        path: "docs/design-system.md",
        why: "design lock",
        sections: ["Tokens"],
      },
    ],
  },
  {
    id: "api",
    title: "API ticket",
    documents: [
      { path: "AGENTS.md", why: "session start" },
      { path: "docs/missing.md", why: "named but absent" },
    ],
  },
];

const LOCK = "# Lock\n\nintro\n\n## Tokens\n\ntoken text\n\n## Patterns\n\n" + "p".repeat(400);
const EXPO = ".agents/skills/expo/expo-overview/SKILL.md";

function tree() {
  const root = mkdtempSync(join(tmpdir(), "budget-tree-"));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("AGENTS.md", "a".repeat(40));
  put("docs/design-system.md", LOCK);
  put("docs/agents/device-flows.md", "d".repeat(80));
  put(".agents/skills/principle-test-behavior/SKILL.md", "t".repeat(12));
  put(".agents/skills/build/SKILL.md", "b".repeat(100));
  put(EXPO, "e".repeat(20));
  return root;
}

function line(object) {
  return `${JSON.stringify(object)}\n`;
}

function toolUse(sessionId, cwd, id, name, input) {
  return line({
    type: "assistant",
    sessionId,
    cwd,
    message: { content: [{ type: "tool_use", id, name, input }] },
  });
}

function toolResult(sessionId, id, content) {
  return line({
    type: "user",
    sessionId,
    message: { content: [{ type: "tool_result", tool_use_id: id, content }] },
  });
}

/** One session that reads AGENTS.md, logged under `folder` with working directory `cwd`. */
function readsAgents(projects, folder, cwd, id) {
  mkdirSync(join(projects, folder), { recursive: true });
  writeFileSync(
    join(projects, folder, `${id}.jsonl`),
    toolUse(id, cwd, `${id}-t`, "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolResult(id, `${id}-t`, "z".repeat(4000)),
  );
}

/**
 * A projects folder with this project's sessions (checkout, a subagent, a folder inside the
 * checkout, a subfolder, a T3 worktree whose branch starts with `private-`) and other projects'
 * sessions (a private repo checkout and its T3 worktree, a project whose name ends the same way).
 */
function logs() {
  const projects = mkdtempSync(join(tmpdir(), "budget-logs-"));
  const cwd = "C:\\work\\kit-collective";
  const mine = join(projects, "C--work-kit-collective");
  mkdirSync(join(mine, "s1", "subagents"), { recursive: true });
  writeFileSync(
    join(mine, "s1.jsonl"),
    toolUse("s1", cwd, "t1", "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolUse("s1", cwd, "t1", "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolResult("s1", "t1", "x".repeat(40)) +
      toolUse("s1", cwd, "t2", "Edit", { file_path: `${cwd}\\apps\\mobile\\app\\a.tsx` }) +
      toolResult("s1", "t2", "ok") +
      toolUse("s1", cwd, "t5", "Skill", { skill: "build" }) +
      toolUse("s1", cwd, "t5", "Skill", { skill: "build" }) +
      toolUse("s1", cwd, "t7", "Skill", { skill: "expo-overview" }) +
      toolUse("s1", cwd, "t8", "Read", { file_path: `${cwd}\\.claude\\skills\\build\\SKILL.md` }) +
      toolResult("s1", "t8", "w".repeat(8)) +
      toolUse("s1", cwd, "t10", "Edit", { file_path: `${cwd}\\AGENTS.md` }) +
      toolResult("s1", "t10", "e".repeat(400)),
  );
  writeFileSync(
    join(mine, "s1", "subagents", "agent-1.jsonl"),
    toolUse("s1", cwd, "t3", "Bash", { command: "sed -n 1,9p docs/design-system.md" }) +
      toolResult("s1", "t3", [{ type: "text", text: "y".repeat(80) }]),
  );
  writeFileSync(
    join(mine, "s2.jsonl"),
    toolUse("s2", cwd, "t4", "Edit", { file_path: `${cwd}\\apps\\api\\src\\x.ts` }) +
      toolResult("s2", "t4", "ok") +
      toolUse("s2", cwd, "t9", "Read", { file_path: `${cwd}\\docs\\agents\\device-flows.md` }) +
      toolResult("s2", "t9", "v".repeat(120)),
  );
  const nested = join(projects, "C--work-kit-collective--claude-worktrees-w");
  mkdirSync(nested, { recursive: true });
  writeFileSync(
    join(nested, "s3.jsonl"),
    toolUse("s3", `${cwd}\\.claude\\worktrees\\w`, "t6", "Write", {
      file_path: `${cwd}\\.claude\\worktrees\\w\\apps\\mobile\\b.tsx`,
    }) + toolResult("s3", "t6", "ok"),
  );
  readsAgents(projects, "C--work-kit-collective-apps-mobile", `${cwd}\\apps\\mobile`, "sub");
  readsAgents(
    projects,
    "C--Users-n--t3-worktrees-kit-collective-private-branch",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective\\private-branch",
    "wt",
  );
  readsAgents(projects, "C--work-kit-collective-private", "C:\\work\\kit-collective-private", "p1");
  readsAgents(
    projects,
    "C--Users-n--t3-worktrees-kit-collective-private-feature",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective-private\\feature",
    "p2",
  );
  readsAgents(
    projects,
    "C--work-other-org-not-kit-collective",
    "C:\\work\\other-org-not-kit-collective",
    "p3",
  );
  return projects;
}

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });

test("tokens are estimated at four characters per token, rounded up", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("abcd"), 1);
  assert.equal(estimateTokens("abcde"), 2);
});

test("extractSections keeps the preamble and the named level-two sections only", () => {
  const text = extractSections(LOCK, ["Tokens"]);
  assert.match(text, /intro/);
  assert.match(text, /token text/);
  assert.doesNotMatch(text, /## Patterns/);
});

test("measureCases sizes each document, the design lock whole and in sections, and totals", () => {
  const [ui, api] = measureCases(tree(), CASES);
  assert.deepEqual(
    ui.rows.map(({ path, tokens }) => [path, tokens]),
    [
      ["AGENTS.md", 10],
      ["docs/design-system.md", estimateTokens(LOCK)],
    ],
  );
  assert.equal(ui.rows[1].sectionTokens, estimateTokens(extractSections(LOCK, ["Tokens"])));
  assert.ok(ui.rows[1].sectionTokens < ui.rows[1].tokens);
  assert.equal(ui.total, 10 + estimateTokens(LOCK));
  assert.equal(ui.totalWithSections, 10 + ui.rows[1].sectionTokens);
  assert.equal(api.rows[1].missing, true);
  assert.equal(api.total, 10);
});

test("a working directory is this project's only when a path segment is the project name exactly", () => {
  const ours = [
    "C:\\Users\\n\\kit-collective",
    "C:\\Users\\n\\kit-collective\\apps\\mobile",
    "C:\\Users\\n\\kit-collective\\.claude\\worktrees\\w",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective\\claude-harness-v2-01",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective\\private-branch",
    "/Users/n/code/kit-collective",
    "/Users/n/.t3/worktrees/kit-collective/main",
  ];
  const theirs = [
    "C:\\Users\\n\\kit-collective-private",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective-private\\feature",
    "C:\\Users\\n\\.t3\\worktrees\\kit-collective-private\\kit-collective",
    "/Users/n/other-org-not-kit-collective",
    "/Users/n/other-org-not-kit-collective/kit-collective",
    "/Users/n/elsewhere",
    "",
  ];
  for (const cwd of ours) assert.equal(isProjectDirectory(cwd, "kit-collective"), true, cwd);
  for (const cwd of theirs) assert.equal(isProjectDirectory(cwd, "kit-collective"), false, cwd);
});

test("only sessions whose working directory is this project's are counted", () => {
  const projects = logs();
  const { sessions, logFiles } = readSessions(
    findSessionLogs(projects, "kit-collective"),
    ["AGENTS.md"],
    { project: "kit-collective" },
  );
  assert.deepEqual(sessions.map((s) => s.id).sort(), ["s1", "s2", "s3", "sub", "wt"]);
  assert.equal(logFiles, 6);
  assert.equal(sessions.find((s) => s.id === "wt").chars["AGENTS.md"], 4000);
});

test("readSessions counts what each session read of the documents and what it edited", () => {
  const { sessions } = readSessions(
    findSessionLogs(logs(), "kit-collective"),
    ["AGENTS.md", "docs/design-system.md", ".agents/skills/build/SKILL.md", EXPO],
    { project: "kit-collective", skillSize: (path) => (path === EXPO ? 0 : 100) },
  );
  const s1 = sessions.find((s) => s.id === "s1");
  // The Edit of AGENTS.md is not a read; a Read through the .claude link is the .agents file.
  assert.deepEqual(s1.chars, {
    "AGENTS.md": 40,
    "docs/design-system.md": 80,
    ".agents/skills/build/SKILL.md": 108,
  });
  // A Skill call for a nested skill names its file; this checkout could not size it.
  assert.deepEqual(s1.unsized, [EXPO]);
  assert.deepEqual([...s1.areas], ["ui"]);
  const s2 = sessions.find((s) => s.id === "s2");
  assert.deepEqual(s2.chars, {});
  assert.deepEqual([...s2.areas], ["api"]);
  assert.deepEqual([...sessions.find((s) => s.id === "s3").areas], ["ui"]);
});

test("the median of an even number of sessions is the mean of the middle two", () => {
  const report = formatReport({
    cases: measureCases(tree(), CASES),
    sessions: [40, 80, 120, 400].map((chars) => ({
      chars: { "AGENTS.md": chars },
      areas: new Set(),
    })),
    logFiles: 4,
    logsDir: "~/logs",
  });
  // 10, 20, 30 and 100 tokens: the median is 25.
  assert.match(report, /\| `AGENTS\.md` \| 4 \| 25 \| 100 \|/);
});

test("the command prints each document with why and tokens, the totals, the method and the counted set", () => {
  const result = run("--root", tree(), "--logs", logs(), "--project", "kit-collective");
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  const [ui, api] = out.split(/^## API ticket$/m);
  assert.match(ui, /^## Mobile UI ticket$/m);
  assert.match(
    out,
    /^Estimating method: characters \/ 4, rounded up \(four characters per token; no tokenizer\)\.$/m,
  );
  // The counted set, part by part.
  for (const part of [
    /Counted set: instructions loaded at every session start/,
    /the engineer, build, verify and tdd skills, WORKFLOW\.md, the principles every ticket meets/,
    /the case's Role and area skills say to read/,
    /the design lock both the whole file and only the sections the case needs/,
    /\(Revision 2026-11-28: Trøjerummet \(mobile\); Goals; .*; Tokens; .*; plus the text before the first section\)/,
    /Not counted: the ticket, its spec and milestone README/,
    /principle-fix-root-causes and principle-model-the-domain/,
    /codebase-design, diagnosing-bugs and signal-up/,
  ]) {
    assert.match(out, part);
  }
  const lock = estimateTokens(LOCK);
  const lockSections = estimateTokens(extractSections(LOCK, ["Tokens"]));
  // Rows: path, reason, tokens; a missing file says so; the lock shows whole and sections.
  assert.match(
    ui,
    /^\| `AGENTS\.md` \| loaded at every session start \(project instructions\) \| 10 \|$/m,
  );
  assert.match(
    ui,
    /^\| `\.agents\/skills\/build\/SKILL\.md` \| engineer preloads build \| 25 \|$/m,
  );
  assert.match(ui, /^\| `WORKFLOW\.md` \| AGENTS\.md: read before writing code \| missing \|$/m);
  assert.match(
    ui,
    /^\| `\.agents\/skills\/principle-test-behavior\/SKILL\.md` \| build Principles: read when you write or keep a test \| 3 \|$/m,
  );
  assert.match(
    ui,
    /^\| `docs\/agents\/device-flows\.md` \| WORKFLOW step 6 and verify PROOF: a mobile slice \| 20 \|$/m,
  );
  assert.match(
    ui,
    new RegExp(
      `^\\| \`docs/design-system\\.md\` \\| build Reads it when UI changes; Frontend loads it \\| ${lock} whole / ${lockSections} sections \\|$`,
      "m",
    ),
  );
  assert.match(
    ui,
    /^\| `\.scratch\/Architecture\/tech-stack\.md` \| WORKFLOW step 7: diff re-read against the architecture lock \| missing \|$/m,
  );
  const uiWhole = 10 + 25 + 3 + 20 + 5 + lock;
  assert.match(
    ui,
    new RegExp(`^\\| \\*\\*Total\\*\\* \\| whole files \\| \\*\\*${uiWhole}\\*\\* \\|$`, "m"),
  );
  assert.match(
    ui,
    new RegExp(
      `^\\| \\*\\*Total\\*\\* \\| design lock by section \\| \\*\\*${uiWhole - lock + lockSections}\\*\\* \\|$`,
      "m",
    ),
  );
  // The API ticket: principles yes, device flows and the lock no.
  const apiTable = api.split("## What sessions actually read")[0];
  assert.match(apiTable, /`\.agents\/skills\/principle-test-behavior\/SKILL\.md` \| [^|]+ \| 3 \|/);
  assert.doesNotMatch(apiTable, /device-flows|design-system\.md/);
  assert.match(apiTable, /^\| \*\*Total\*\* \| whole files \| \*\*38\*\* \|$/m);
  assert.doesNotMatch(apiTable, /design lock by section/);
});

test("the command prints what this project's sessions read, and no session text", () => {
  const result = run("--root", tree(), "--logs", logs(), "--project", "kit-collective");
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  assert.match(out, /\(6 files, subagents included in their session\)/);
  assert.match(out, /### All sessions\n\nSessions counted: 5\n/);
  assert.match(out, /### UI sessions\n\nSessions counted: 2\n/);
  assert.deepEqual(out.match(/^### .+$/gm), [
    "### All sessions",
    "### UI sessions",
    "### API sessions",
  ]);
  const [, all, uiSessions, apiSessions] = out.split(/^### /m);
  // AGENTS.md: s1 read 10 tokens, sub and wt 1,000 each; the other projects' sessions do not count.
  assert.match(all, /^\| `AGENTS\.md` \| 3 \| 1,000 \| 1,000 \|$/m);
  // Per session: s1 10 + 27 + 5 + 20 = 62, s2 30, sub and wt 1,000. The median of four is (62 + 1,000) / 2.
  assert.match(all, /^\| \*\*All of them together\*\* \| 4 \| 531 \| 1,000 \|$/m);
  // UI sessions are s1 and s3, and only s1 read anything, so the rows differ from all sessions'.
  assert.match(uiSessions, /^UI sessions\n\nSessions counted: 2\n/);
  assert.match(uiSessions, /^\| `AGENTS\.md` \| 1 \| 10 \| 10 \|$/m);
  assert.match(uiSessions, /^\| \*\*All of them together\*\* \| 1 \| 62 \| 62 \|$/m);
  // The API session s2 read the device-flows guide: 120 characters, 30 tokens.
  assert.match(apiSessions, /^API sessions\n\nSessions counted: 1\n/);
  assert.match(apiSessions, /^\| `docs\/agents\/device-flows\.md` \| 1 \| 30 \| 30 \|$/m);
  assert.doesNotMatch(apiSessions, /`AGENTS\.md`/);
  assert.match(apiSessions, /^\| \*\*All of them together\*\* \| 1 \| 30 \| 30 \|$/m);
  assert.doesNotMatch(out, /x{40}|y{80}|z{40}|v{120}/);
});

test("with no logs the report says so instead of printing zero", () => {
  const empty = mkdtempSync(join(tmpdir(), "budget-empty-"));
  const result = run("--root", tree(), "--logs", empty, "--project", "kit-collective");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No session logs found/);
  assert.doesNotMatch(result.stdout, /Sessions counted: 0/);
});

test("an error inside the command is reported and still exits 0", () => {
  for (const args of [
    ["--root"],
    ["--root", tree(), "--logs"],
    ["--root", tree(), "--logs", logs(), "--add", join(tmpdir(), "no-such-budget-file.json")],
    ["--root", tree(), "--logs", logs(), "--add"],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 0, `${args.join(" ")}: ${result.stderr}`);
    assert.match(
      result.stdout,
      /^context-budget: could not measure \(.+\)\. Exiting 0/m,
      args.join(" "),
    );
  }
});

test("a missing root still exits 0", () => {
  const result = run("--root", join(tmpdir(), "no-such-root-budget"), "--logs", logs());
  assert.equal(result.status, 0, result.stderr);
});

test("--json prints one machine's sessions as numbers only, and --add merges another machine", () => {
  const json = run("--root", tree(), "--logs", logs(), "--project", "kit-collective", "--json");
  assert.equal(json.status, 0, json.stderr);
  const machine = JSON.parse(json.stdout);
  assert.equal(machine.logFiles, 6);
  assert.equal(machine.sessions.length, 5);
  assert.doesNotMatch(json.stdout, /"s1"|work|private|other-org|x{40}|y{80}/);
  const file = join(mkdtempSync(join(tmpdir(), "budget-add-")), "other.json");
  const other = JSON.parse(json.stdout);
  // A Skill call the other machine could not size takes this checkout's file size; a zero read stays zero.
  other.sessions.push({ chars: {}, areas: [], unsized: [".agents/skills/build/SKILL.md"] });
  other.sessions.push({ chars: { "docs/design-system.md": 0 }, areas: [], unsized: [] });
  writeFileSync(file, JSON.stringify(other));
  const merged = run(
    "--root",
    tree(),
    "--logs",
    logs(),
    "--project",
    "kit-collective",
    "--add",
    file,
  );
  assert.equal(merged.status, 0, merged.stderr);
  assert.match(merged.stdout, /2 machines/);
  assert.match(merged.stdout, /12 files/);
  assert.match(merged.stdout, /Sessions counted: 12/);
  // This machine's s1 read 108 characters of it (27 tokens); the added session's call is 100 (25).
  assert.match(merged.stdout, /`\.agents\/skills\/build\/SKILL\.md` \| 3 \| 27 \| 27 \|/);
  assert.match(merged.stdout, /`docs\/design-system\.md` \| 2 \| 20 \| 20 \|/);
  assert.match(merged.stdout, /### UI sessions\n\nSessions counted: 4/);
});

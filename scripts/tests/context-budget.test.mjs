import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  estimateTokens,
  extractSections,
  findSessionLogs,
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

function tree() {
  const root = mkdtempSync(join(tmpdir(), "budget-tree-"));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("AGENTS.md", "a".repeat(40));
  put("docs/design-system.md", LOCK);
  put(".agents/skills/build/SKILL.md", "b".repeat(100));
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

/** A projects folder with one log for this project and one for another project. */
function logs() {
  const projects = mkdtempSync(join(tmpdir(), "budget-logs-"));
  const cwd = "C:\\work\\kit-collective";
  const mine = join(projects, "C--work-kit-collective");
  const other = join(projects, "C--work-kit-collective-private");
  mkdirSync(join(mine, "s1", "subagents"), { recursive: true });
  mkdirSync(other, { recursive: true });
  writeFileSync(
    join(mine, "s1.jsonl"),
    toolUse("s1", cwd, "t1", "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolUse("s1", cwd, "t1", "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolResult("s1", "t1", "x".repeat(40)) +
      toolUse("s1", cwd, "t2", "Edit", { file_path: `${cwd}\\apps\\mobile\\app\\a.tsx` }) +
      toolResult("s1", "t2", "ok") +
      toolUse("s1", cwd, "t5", "Skill", { skill: "build" }) +
      toolUse("s1", cwd, "t5", "Skill", { skill: "build" }),
  );
  writeFileSync(
    join(mine, "s1", "subagents", "agent-1.jsonl"),
    toolUse("s1", cwd, "t3", "Bash", { command: "sed -n 1,9p docs/design-system.md" }) +
      toolResult("s1", "t3", [{ type: "text", text: "y".repeat(80) }]),
  );
  writeFileSync(
    join(mine, "s2.jsonl"),
    toolUse("s2", cwd, "t4", "Edit", { file_path: `${cwd}\\apps\\api\\src\\x.ts` }) +
      toolResult("s2", "t4", "ok"),
  );
  writeFileSync(
    join(other, "p1.jsonl"),
    toolUse("p1", cwd, "t9", "Read", { file_path: `${cwd}\\AGENTS.md` }) +
      toolResult("p1", "t9", "z".repeat(4000)),
  );
  const nested = join(projects, "C--work-kit-collective--claude-worktrees-w");
  mkdirSync(nested, { recursive: true });
  writeFileSync(
    join(nested, "s3.jsonl"),
    toolUse("s3", cwd, "t6", "Write", { file_path: `${cwd}\\apps\\mobile\\b.tsx` }) +
      toolResult("s3", "t6", "ok"),
  );
  return projects;
}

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

test("findSessionLogs takes this project's logs and subagent logs, never another project's", () => {
  const projects = logs();
  const files = findSessionLogs(projects, "kit-collective").map((file) =>
    relative(projects, file).replaceAll("\\", "/"),
  );
  assert.deepEqual(files.sort(), [
    "C--work-kit-collective--claude-worktrees-w/s3.jsonl",
    "C--work-kit-collective/s1.jsonl",
    "C--work-kit-collective/s1/subagents/agent-1.jsonl",
    "C--work-kit-collective/s2.jsonl",
  ]);
});

test("readSessions counts what each session read of the documents and what it edited", () => {
  const sessions = readSessions(
    findSessionLogs(logs(), "kit-collective"),
    ["AGENTS.md", "docs/design-system.md", ".agents/skills/build/SKILL.md"],
    () => 100,
  );
  assert.equal(sessions.length, 3);
  const s1 = sessions.find((s) => s.id === "s1");
  assert.deepEqual(s1.chars, {
    "AGENTS.md": 40,
    "docs/design-system.md": 80,
    ".agents/skills/build/SKILL.md": 100,
  });
  assert.deepEqual([...s1.areas], ["ui"]);
  const s2 = sessions.find((s) => s.id === "s2");
  assert.deepEqual(s2.chars, {});
  assert.deepEqual([...s2.areas], ["api"]);
});

test("the command prints both cases, the method, the counted set and the sessions, and exits 0", () => {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, "--root", tree(), "--logs", logs(), "--project", "kit-collective"],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  assert.match(out, /Mobile UI ticket/);
  assert.match(out, /API ticket/);
  assert.match(out, /four characters per token/);
  assert.match(out, /Counted set/);
  assert.match(out, /docs\/design-system\.md/);
  assert.match(out, /Sessions counted: 3/);
  assert.match(out, /### UI sessions[\s\S]*\| \*\*All of them together\*\* \| 1 \| 55 \| 55 \|/);
  assert.doesNotMatch(out, /x{40}|y{80}|z{40}/);
});

test("with no logs the report says so instead of printing zero", () => {
  const empty = mkdtempSync(join(tmpdir(), "budget-empty-"));
  const result = spawnSync(
    process.execPath,
    [SCRIPT, "--root", tree(), "--logs", empty, "--project", "kit-collective"],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No session logs found/);
  assert.doesNotMatch(result.stdout, /Sessions counted: 0/);
});

test("a missing root still exits 0", () => {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, "--root", join(tmpdir(), "no-such-root-budget"), "--logs", logs()],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("--json prints one machine's sessions as numbers only, and --add merges another machine", () => {
  const json = spawnSync(
    process.execPath,
    [SCRIPT, "--root", tree(), "--logs", logs(), "--project", "kit-collective", "--json"],
    { encoding: "utf8" },
  );
  assert.equal(json.status, 0, json.stderr);
  const machine = JSON.parse(json.stdout);
  assert.equal(machine.logFiles, 4);
  assert.equal(machine.sessions.length, 3);
  assert.doesNotMatch(json.stdout, /"s1"|work|x{40}|y{80}/);
  const file = join(mkdtempSync(join(tmpdir(), "budget-add-")), "other.json");
  const other = JSON.parse(json.stdout);
  other.sessions.push({ chars: { ".agents/skills/build/SKILL.md": 0 }, areas: [] });
  writeFileSync(file, JSON.stringify(other));
  const merged = spawnSync(
    process.execPath,
    [SCRIPT, "--root", tree(), "--logs", logs(), "--project", "kit-collective", "--add", file],
    { encoding: "utf8" },
  );
  assert.equal(merged.status, 0, merged.stderr);
  assert.match(merged.stdout, /2 machines/);
  assert.match(merged.stdout, /8 files/);
  assert.match(merged.stdout, /Sessions counted: 7/);
  // A Skill call the other machine could not size (0) takes this checkout's file size.
  assert.match(merged.stdout, /`\.agents\/skills\/build\/SKILL\.md` \| 3 \| 25 \|/);
  assert.match(merged.stdout, /### UI sessions\n\nSessions counted: 4/);
});

import "./offline-github.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "..", "tracker.mjs");
const FAKE = pathToFileURL(join(HERE, "fake-github-tracker.mjs")).href;
const STATUSES = [
  "Draft",
  "Ready",
  "In progress",
  "In review",
  "To merge",
  "Done",
  "Needs decision",
];

const issue = (number, title, extra = {}) => ({
  id: `I_${number}`,
  number,
  title,
  body: `Body of ${title}`,
  state: "OPEN",
  milestone: null,
  blockedBy: [],
  comments: [],
  ...extra,
});

/** The private repository's issues and Project, and a `gh` on PATH that answers for them. */
function github({ issues, items }) {
  const dir = mkdtempSync(join(tmpdir(), "tracker-"));
  const state = join(dir, "state.json");
  writeFileSync(state, JSON.stringify({ statuses: STATUSES, issues, items }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node\nimport(${JSON.stringify(FAKE)});\n`);
  chmodSync(join(bin, "gh"), 0o755);
  const env = {
    ...process.env,
    FAKE_GH_STATE: state,
    PATH: `${bin}${delimiter}${process.env.PATH}`,
  };
  return {
    run: (...args) => spawnSync("node", [SCRIPT, ...args], { encoding: "utf8", env, input: "" }),
    runWithInput: (input, ...args) =>
      spawnSync("node", [SCRIPT, ...args], { encoding: "utf8", env, input }),
    state: () => JSON.parse(readFileSync(state, "utf8")),
    calls: () =>
      readFileSync(`${state}.calls`, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
  };
}

const item = (number, status) => ({ id: `IT-${number}`, issue: number, status });

test("list names the Ready tickets whose blockers are closed, across pages of the Project", () => {
  const gh = github({
    issues: [
      issue(1, "free"),
      issue(2, "waits", { blockedBy: [3] }),
      issue(3, "still open"),
      issue(4, "after blocker", { blockedBy: [5] }),
      issue(5, "closed blocker", { state: "CLOSED" }),
      issue(6, "a draft"),
      issue(7, "on the last page"),
      issue(8, "already finished", { state: "CLOSED" }),
    ],
    items: [
      item(1, "Ready"),
      item(2, "Ready"),
      item(3, "In progress"),
      item(4, "Ready"),
      item(5, "Done"),
      item(6, "Draft"),
      item(7, "Ready"),
      item(8, "Ready"),
    ],
  });
  const result = gh.run("list");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split("\n"), [
    "#1 free",
    "#4 after blocker",
    "#7 on the last page",
  ]);
});

test("read prints the title, status, milestone, blockers and body of one ticket", () => {
  const gh = github({
    issues: [
      issue(3, "the blocker", { state: "CLOSED" }),
      issue(4, "the ticket", { milestone: "repo-boundary · M2 Documents out", blockedBy: [3] }),
    ],
    items: [item(4, "In progress")],
  });
  const result = gh.run("read", "4");
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.split("\n");
  assert.equal(lines[0], "#4 the ticket");
  assert.ok(lines.includes("Status: In progress"), result.stdout);
  assert.ok(lines.includes("Milestone: repo-boundary · M2 Documents out"), result.stdout);
  assert.ok(lines.includes("Blocked by: #3 (closed)"), result.stdout);
  assert.ok(lines.includes("Body of the ticket"), result.stdout);
});

test("read of a ticket outside the Project says it has no status and no blockers", () => {
  const gh = github({ issues: [issue(9, "loose")], items: [] });
  const result = gh.run("read", "9");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes("Status: none"), result.stdout);
  assert.ok(result.stdout.includes("Blocked by: none"), result.stdout);
});

test("status moves a ticket in the Project and leaves the issue open", () => {
  const gh = github({ issues: [issue(4, "t")], items: [item(4, "Ready")] });
  const result = gh.run("status", "4", "in-progress");
  assert.equal(result.status, 0, result.stderr);
  const after = gh.state();
  assert.equal(after.items[0].status, "In progress");
  assert.equal(after.issues[0].state, "OPEN");
});

test("status puts a ticket that is not in the Project there first", () => {
  const gh = github({ issues: [issue(9, "loose")], items: [] });
  const result = gh.run("status", "9", "Draft");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(gh.state().items, [{ id: "IT-9", issue: 9, status: "Draft" }]);
});

test("status Done closes the issue as completed, so what it blocks may start", () => {
  const gh = github({ issues: [issue(4, "t")], items: [item(4, "To merge")] });
  const result = gh.run("status", "4", "Done");
  assert.equal(result.status, 0, result.stderr);
  const after = gh.state();
  assert.equal(after.items[0].status, "Done");
  assert.equal(after.issues[0].state, "CLOSED");
  assert.equal(after.issues[0].closedAs, "completed");
});

test("status refuses a name the Project does not hold and changes nothing", () => {
  const gh = github({ issues: [issue(4, "t")], items: [item(4, "Ready")] });
  const result = gh.run("status", "4", "merged");
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /Draft, Ready, In progress, In review, To merge, Done, Needs decision/,
  );
  assert.equal(gh.state().items[0].status, "Ready");
});

test("note adds a comment from the option or from standard input", () => {
  const gh = github({ issues: [issue(4, "t")], items: [] });
  assert.equal(gh.run("note", "4", "-m", "first").status, 0);
  assert.equal(gh.runWithInput("second\nline two\n", "note", "4").status, 0);
  assert.deepEqual(gh.state().issues[0].comments, ["first", "second\nline two"]);
});

test("note refuses an empty text and writes nothing", () => {
  const gh = github({ issues: [issue(4, "t")], items: [] });
  assert.equal(gh.runWithInput("  \n", "note", "4").status, 1);
  assert.deepEqual(gh.state().issues[0].comments, []);
});

test("every call goes to the private repository and its Project, never the public repository", () => {
  const gh = github({ issues: [issue(4, "t")], items: [item(4, "Ready")] });
  for (const args of [["list"], ["read", "4"], ["status", "4", "Done"], ["note", "4", "-m", "x"]]) {
    const result = gh.run(...args);
    assert.equal(result.status, 0, `${args.join(" ")}: ${result.stderr}`);
  }
  const text = JSON.stringify(gh.calls());
  assert.ok(text.includes("kit-collective-private"), text);
  assert.ok(!/kit-collective(?!-private)/.test(text), text);
});

test("a command that does not exist is a usage error", () => {
  const gh = github({ issues: [], items: [] });
  assert.equal(gh.run("frobnicate").status, 2);
  assert.equal(gh.run("status", "4").status, 2);
});

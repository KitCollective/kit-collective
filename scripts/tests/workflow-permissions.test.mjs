// harness-v2/74: a workflow token gets the rights a workflow names, and a pull request can start
// workflows. The repository's default token is read-only, but that is a setting in the settings
// page, not in the code: a workflow that names nothing runs on whatever the setting is. This test
// is red when a workflow file names nothing, and when a pull-request workflow can write what it
// has no reason to write.
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const WORKFLOWS = new URL("../../.github/workflows/", import.meta.url);

/** Events a pull request, a comment on one, or a queue entry can start a run on. */
const PULL_REQUEST_EVENTS = new Set([
  "pull_request",
  "pull_request_target",
  "pull_request_review",
  "pull_request_review_comment",
  "merge_group",
  "issue_comment",
  "workflow_run",
]);

/**
 * Workflows no pull request can start (checked below), which name no permissions yet. They sit
 * outside harness-v2/74's write scope; a new workflow file is checked unless it is added here.
 */
const NOT_STARTED_BY_A_PULL_REQUEST = new Set([
  "deploy-api.yml",
  "wire-coolify-fk-listing.yml",
  "wire-coolify-nest.yml",
  "wire-coolify-seed-mcp.yml",
]);

const files = () =>
  readdirSync(WORKFLOWS)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();
const read = (name) => readFileSync(new URL(name, WORKFLOWS), "utf8");

const code = (text) =>
  text
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");

/** The lines under a key, up to the next line that is not indented deeper than the key. */
function block(lines, start, indent) {
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "") continue;
    if (line.length - line.trimStart().length <= indent) break;
    body.push(line);
  }
  return body;
}

/** `permissions:` as a string (`read-all`, `write-all`), a map, or null when it is not named. */
function permissionsAt(lines, start, indent) {
  const inline = lines[start].slice(lines[start].indexOf(":") + 1).trim();
  if (inline) return inline === "{}" ? {} : inline;
  return Object.fromEntries(
    block(lines, start, indent).map((line) => {
      const [key, value] = line.trim().split(/:\s*/);
      return [key, value];
    }),
  );
}

/** What a workflow file names: its events, its top-level permissions, each job's own. */
export function describe(text) {
  const lines = code(text).split("\n");
  const at = (pattern) => lines.findIndex((line) => pattern.test(line));
  const top = at(/^permissions:/);
  const on = at(/^on:/);
  const jobs = at(/^jobs:/);
  const inlineOn = on >= 0 ? lines[on].slice(3).trim() : "";
  const events = inlineOn
    ? inlineOn
        .replace(/[[\]]/g, "")
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean)
    : on >= 0
      ? block(lines, on, 0)
          .filter((line) => /^ {2}\w/.test(line))
          .map((line) => line.trim().split(":")[0])
      : [];
  const jobList = {};
  if (jobs >= 0) {
    block(lines, jobs, 0).forEach((line, index, body) => {
      const name = /^ {2}([\w-]+):\s*$/.exec(line)?.[1];
      if (!name) return;
      const own = body.slice(index + 1);
      const end = own.findIndex((l) => /^ {2}\S/.test(l));
      const inside = end < 0 ? own : own.slice(0, end);
      const permissionLine = inside.findIndex((l) => /^ {4}permissions:/.test(l));
      jobList[name] = {
        permissions: permissionLine < 0 ? null : permissionsAt(inside, permissionLine, 4),
        text: inside.join("\n"),
      };
    });
  }
  return {
    events,
    permissions: top < 0 ? null : permissionsAt(lines, top, 0),
    jobs: jobList,
  };
}

const writes = (permissions) =>
  typeof permissions === "string"
    ? permissions === "write-all"
      ? ["write-all"]
      : []
    : Object.entries(permissions ?? {})
        .filter(([, value]) => value === "write")
        .map(([key]) => key);

/** Why a workflow file fails the rule, or null. The rule, once, for the files and for the proof. */
export function whyNotExplicit(text) {
  const { permissions, jobs } = describe(text);
  const everyJobNamesItsOwn =
    Object.values(jobs).length > 0 && Object.values(jobs).every((j) => j.permissions);
  if (!permissions && !everyJobNamesItsOwn) {
    return "names no `permissions:` at the top, and not every job names its own";
  }
  const all = [permissions, ...Object.values(jobs).map((j) => j.permissions)];
  if (all.some((p) => writes(p).includes("write-all"))) return "grants `write-all`";
  return null;
}

test("every workflow file names its token's permissions", () => {
  const missing = files()
    .filter((name) => !NOT_STARTED_BY_A_PULL_REQUEST.has(name))
    .map((name) => [name, whyNotExplicit(read(name))])
    .filter(([, why]) => why);
  assert.deepEqual(missing, []);
});

test("the rule is red for a workflow that names nothing, or grants everything", () => {
  const bare = "name: x\non:\n  pull_request:\njobs:\n  a:\n    runs-on: ubuntu-latest\n";
  assert.match(whyNotExplicit(bare), /names no `permissions:`/);
  assert.match(
    whyNotExplicit(`${bare.replace("jobs:", "permissions: write-all\njobs:")}`),
    /write-all/,
  );
  assert.equal(
    whyNotExplicit(`${bare.replace("jobs:", "permissions:\n  contents: read\njobs:")}`),
    null,
  );
  // A job's own block counts when no top-level one is named, and only when every job has one.
  const perJob = "on: push\njobs:\n  a:\n    permissions:\n      contents: read\n    runs-on: x\n";
  assert.equal(whyNotExplicit(perJob), null);
  assert.match(whyNotExplicit(`${perJob}  b:\n    runs-on: x\n`), /names no/);
});

test("a workflow that is exempt from the rule cannot be started by a pull request", () => {
  for (const name of NOT_STARTED_BY_A_PULL_REQUEST) {
    const started = describe(read(name)).events.filter((event) => PULL_REQUEST_EVENTS.has(event));
    assert.deepEqual(started, [], `${name} is started by ${started}`);
  }
  for (const name of NOT_STARTED_BY_A_PULL_REQUEST) {
    assert.ok(files().includes(name), `${name} is exempt but is not a workflow file`);
  }
});

test("CI, which runs the pull request's own code, can write nothing", () => {
  const { permissions, jobs } = describe(read("ci.yml"));
  assert.ok(permissions, "ci.yml names its permissions");
  assert.deepEqual(writes(permissions), []);
  assert.deepEqual(
    Object.entries(jobs).flatMap(([job, { permissions: own }]) =>
      writes(own).map((w) => `${job}: ${w}`),
    ),
    [],
  );
});

test("the review workflow writes check runs only where it writes a verdict", () => {
  const { permissions, jobs } = describe(read("non-claude-review.yml"));
  assert.deepEqual(writes(permissions), [], "nothing is written by default");
  const writers = Object.entries(jobs)
    .filter(([, { permissions: own }]) => writes(own).length > 0)
    .map(([job, { permissions: own }]) => [job, writes(own)]);
  assert.deepEqual(writers, [
    ["review", ["checks"]],
    ["merge-word", ["checks"]],
  ]);
  // The queue's job reads the verdict and the runs behind it, and writes nothing.
  assert.equal(jobs["non-claude-review"].permissions.checks, "read");
  assert.equal(jobs["non-claude-review"].permissions.actions, "read");
});

test("what a verdict is checked against can be read: the review jobs may read workflow runs", () => {
  const { jobs } = describe(read("non-claude-review.yml"));
  for (const job of ["review", "merge-word", "non-claude-review"]) {
    assert.equal(jobs[job].permissions.actions, "read", `${job} reads workflow runs`);
  }
});

// A pull request cannot change how it is judged: the workflow runs from the base branch.
test("the review workflow starts on pull_request_target, never on a pull_request event", () => {
  const { events } = describe(read("non-claude-review.yml"));
  assert.deepEqual(events.sort(), ["issue_comment", "merge_group", "pull_request_target"]);
});

test("no job of the review workflow checks out the pull request's code", () => {
  const { jobs } = describe(read("non-claude-review.yml"));
  for (const [name, { text }] of Object.entries(jobs)) {
    assert.doesNotMatch(text, /github\.(head_ref|event\.pull_request\.head)/, name);
    assert.doesNotMatch(text, /refs\/pull\//, name);
  }
  // The queue runs the script of the queue's base commit, not the merge group's head.
  assert.match(
    jobs["non-claude-review"].text,
    /ref: \$\{\{ github\.event\.merge_group\.base_sha \}\}/,
  );
  for (const name of ["review", "merge-word"]) {
    assert.doesNotMatch(jobs[name].text, /^\s+ref:/m, `${name} checks out the default ref`);
  }
});

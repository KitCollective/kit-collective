import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, green, measure, pull, workflowRun, world } from "./waiting-time-world.mjs";

const WEEK = ["2026-12-02"];
const NOW = { now: "2026-12-10T00:00:00Z" };

test("a kc-issue question waits from asked to answered", () => {
  const given = world({
    runs: [
      workflowRun("run-1", [
        { name: "root", kind: "agent", startedAt: "2026-12-03T00:00:00Z", endedAt: null },
        ask("decision", "2026-12-03T08:00:00Z", "2026-12-03T10:30:00Z"),
      ]),
      workflowRun("run-2", [ask("decision", "2026-12-03T08:00:00Z", "2026-12-03T09:00:00Z")], {
        workflow: "other",
      }),
    ],
  });
  assert.deepEqual(measure(given, WEEK, NOW).rows, [
    {
      source: "questions",
      id: "run-1/decision",
      start: "2026-12-03T08:00:00Z",
      end: "2026-12-03T10:30:00Z",
      hours: "2.50",
    },
  ]);
});

test("a merge Question and its pull request give one matter", () => {
  const given = world({
    pulls: [pull(7, "2026-12-03T12:00:00Z")],
    checks: green("head7", "2026-12-03T08:00:00Z"),
    runs: [workflowRun("run-1", [ask("merge-7", "2026-12-03T09:00:00Z", "2026-12-03T11:00:00Z")])],
  });
  const seen = measure(given, WEEK, NOW);
  assert.deepEqual(seen.ids, ["#7"]);
  assert.match(seen.text, /^questions: 0 measured, 0 not measured$/m);
});

test("a merge Question whose pull request merges after the week is left to that week", () => {
  const given = world({
    pulls: [pull(7, "2026-12-09T12:00:00Z")],
    checks: green("head7", "2026-12-03T08:00:00Z"),
    runs: [workflowRun("run-1", [ask("merge-7", "2026-12-03T09:00:00Z", "2026-12-03T11:00:00Z")])],
  });
  assert.deepEqual(measure(given, WEEK, NOW).rows, []);
  assert.deepEqual(measure(given, ["2026-12-09"], NOW).ids, ["#7"]);
});

test("a merge with no start is measured by its merge Question instead", () => {
  const given = world({
    pulls: [pull(7, "2026-12-03T12:00:00Z")],
    runs: [workflowRun("run-1", [ask("merge-7", "2026-12-03T09:00:00Z", "2026-12-03T11:00:00Z")])],
  });
  const seen = measure(given, WEEK, NOW);
  assert.deepEqual(seen.ids, ["run-1/merge-7"]);
  assert.deepEqual(seen.notMeasured, []);
});

test("two merge Questions for one unmerged pull request are one matter", () => {
  const given = world({
    runs: [
      workflowRun("run-1", [ask("merge-7", "2026-12-03T09:00:00Z", "2026-12-03T10:00:00Z")]),
      workflowRun("run-2", [ask("merge-7", "2026-12-04T09:00:00Z", "2026-12-04T10:00:00Z")]),
    ],
  });
  assert.deepEqual(measure(given, WEEK, NOW).rows, [
    {
      source: "questions",
      id: "run-1/merge-7",
      start: "2026-12-03T09:00:00Z",
      end: "2026-12-04T10:00:00Z",
      hours: "25.00",
    },
  ]);
});

test("an open question counts to the time of measuring, unless it began after the week", () => {
  const given = world({
    runs: [
      workflowRun("run-1", [ask("decision", "2026-12-08T00:00:00Z")]),
      workflowRun("run-2", [ask("decision", "2026-12-09T00:00:00Z")]),
    ],
  });
  assert.deepEqual(measure(given, WEEK, NOW).rows, [
    {
      source: "questions",
      id: "run-1/decision",
      start: "2026-12-08T00:00:00Z",
      end: "2026-12-10T00:00:00Z (open)",
      hours: "48.00",
    },
  ]);
});

test("a question left unanswered stops waiting when its run ends", () => {
  const given = world({
    runs: [
      workflowRun("run-1", [ask("decision", "2026-12-03T00:00:00Z")], {
        endedAt: "2026-12-03T06:00:00Z",
      }),
    ],
  });
  assert.equal(measure(given, WEEK, NOW).rows[0].hours, "6.00");
});

test("a question with no start is listed as not measured", () => {
  const given = world({
    runs: [workflowRun("run-1", [ask("decision", null, "2026-12-03T06:00:00Z")])],
  });
  const seen = measure(given, WEEK, NOW);
  assert.deepEqual(seen.rows, []);
  assert.deepEqual(seen.notMeasured, [
    ["questions", "run-1/decision", "the run has no time for when it was asked"],
  ]);
});

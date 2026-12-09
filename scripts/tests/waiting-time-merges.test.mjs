import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { check, green, measure, pull, world } from "./waiting-time-world.mjs";

const WEEK = ["2026-12-02"];

test("a merge waits from the last required check going green until the merge", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z")],
    checks: [
      check("unit", "head1", "2026-12-03T08:00:00Z"),
      check("second-opinion", "head1", "2026-12-03T09:00:00Z"),
    ],
  });
  const seen = measure(given, WEEK);
  assert.equal(seen.code, 0, seen.errors);
  assert.deepEqual(seen.rows, [
    {
      source: "merges",
      id: "#1",
      start: "2026-12-03T09:00:00Z",
      end: "2026-12-03T12:00:00Z",
      hours: "3.00",
    },
  ]);
});

test("a re-run check counts from its first success, not the later one", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z")],
    checks: [
      check("unit", "head1", "2026-12-03T07:00:00Z", "failure"),
      check("unit", "head1", "2026-12-03T08:00:00Z"),
      check("unit", "head1", "2026-12-03T11:00:00Z"),
      check("second-opinion", "head1", "2026-12-03T06:00:00Z"),
    ],
  });
  assert.equal(measure(given, WEEK).rows[0].start, "2026-12-03T08:00:00Z");
});

test("a success on an earlier head does not count after the head moved", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z", { sha: "new" })],
    checks: [
      ...green("old", "2026-12-03T01:00:00Z").map((c) => ({ ...c, listedOn: "new" })),
      ...green("new", "2026-12-03T10:00:00Z"),
    ],
  });
  assert.equal(measure(given, WEEK).rows[0].hours, "2.00");
});

test("a run on the merge queue's commit is ignored", () => {
  const queued = green("queue-commit", "2026-12-03T11:55:00Z").map((c) => ({
    ...c,
    listedOn: "head1",
  }));
  const onlyQueued = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z")],
    checks: [check("unit", "head1", "2026-12-03T10:00:00Z"), ...queued],
  });
  const seen = measure(onlyQueued, WEEK);
  assert.deepEqual(seen.rows, []);
  assert.deepEqual(seen.notMeasured, [
    ["merges", "#1", "second-opinion did not succeed on the merged head before the merge"],
  ]);
});

test("a required check posted as a commit status counts like a check run", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z")],
    checks: [check("unit", "head1", "2026-12-03T08:00:00Z")],
    statuses: {
      head1: [
        { context: "second-opinion", state: "success", created_at: "2026-12-03T11:00:00Z" },
        { context: "second-opinion", state: "failure", created_at: "2026-12-03T10:00:00Z" },
      ],
    },
  });
  assert.equal(measure(given, WEEK).rows[0].hours, "1.00");
});

test("a check from another app than the rule names does not count", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z")],
    checks: [
      check("unit", "head1", "2026-12-03T08:00:00Z"),
      check("second-opinion", "head1", "2026-12-03T09:00:00Z", "success", 999),
    ],
  });
  assert.deepEqual(measure(given, WEEK).rows, []);
});

test("a merge with no start is listed with its reason, never as zero hours", () => {
  const given = world({
    pulls: [pull(1, "2026-12-03T12:00:00Z"), pull(2, "2026-12-03T12:00:00Z")],
    checks: [...green("head1", "2026-12-03T08:00:00Z"), ...green("head2", "2026-12-03T13:00:00Z")],
  });
  const seen = measure(given, WEEK);
  assert.deepEqual(seen.ids, ["#1"]);
  assert.deepEqual(seen.notMeasured, [
    ["merges", "#2", "unit, second-opinion did not succeed on the merged head before the merge"],
  ]);
  assert.match(seen.text, /^median hours: 4\.00 \(1 matters\)$/m);
  assert.match(seen.text, /^merges: 1 measured, 1 not measured$/m);
});

test("the median of an even number of matters is the mean of the middle two", () => {
  const pulls = [1, 2, 4, 9].map((hours, i) => pull(i + 1, `2026-12-03T${10 + hours}:00:00Z`));
  const given = world({
    pulls,
    checks: pulls.flatMap((p) => green(p.head.sha, "2026-12-03T10:00:00Z")),
  });
  assert.match(measure(given, WEEK).text, /^median hours: 3\.00 \(4 matters\)$/m);
});

test("merged pull requests past the first page of the list are measured", () => {
  const pulls = Array.from({ length: 101 }, (_, i) =>
    pull(i + 1, new Date(Date.parse("2026-12-03T12:00:00Z") + i * 1000).toISOString()),
  );
  const given = world({
    pulls,
    checks: pulls.flatMap((p) => green(p.head.sha, "2026-12-03T11:00:00Z")),
  });
  assert.equal(measure(given, WEEK).rows.length, 101);
});

test("the seven days are whole days in Europe/Lisbon, summer time included", () => {
  const merged = ["2026-08-09T22:59:59Z", "2026-08-09T23:00:00Z", "2026-08-16T22:59:59Z"];
  const pulls = [...merged, "2026-08-16T23:00:00Z"].map((at, i) => pull(i + 1, at));
  const given = world({
    pulls,
    checks: pulls.flatMap((p) => green(p.head.sha, "2026-08-09T00:00:00Z")),
  });
  assert.deepEqual(measure(given, ["2026-08-10"], { now: "2026-09-01T00:00:00Z" }).ids, [
    "#2",
    "#3",
  ]);
});

test("a start date that is no date is refused before anything is read", () => {
  for (const argv of [[], ["yesterday"], ["2026-02-30"], ["2026-12-02", "2026-12-09"]]) {
    const given = world();
    const seen = measure(given, argv);
    assert.equal(seen.code, 2, argv.join(" "));
    assert.deepEqual(given.calls, []);
  }
});

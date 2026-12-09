import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { issue, measure, quietRepository, ticket, world } from "./waiting-time-world.mjs";

const WEEK = ["2026-12-02"];
const NOW = { now: "2026-12-10T00:00:00Z" };
const SCRATCH = ".scratch/shop/issues/04-checkout.md";
const TRACKER = "tracker/shop/issues/04-checkout.md";

const set = (repo, at, path, status) => repo.commit(at, { write: { [path]: ticket(status) } });
const spans = (seen) => seen.rows.map((row) => [row.id, row.start, row.end, row.hours]);
const publicRepo = () => quietRepository(".scratch");
const privateRepo = () => quietRepository("tracker");

test("a ticket file waits from the commit that sets needs-decision to the one that leaves it", () => {
  const files = privateRepo();
  set(files, "2026-12-03T00:00:00Z", TRACKER, "ready");
  set(files, "2026-12-03T08:00:00Z", TRACKER, "needs-decision (waiting)");
  files.commit("2026-12-03T09:00:00Z", {
    write: { [TRACKER]: `${ticket("needs-decision (waiting)")}\nStatus: merged, in a note\n` },
  });
  set(files, "2026-12-03T12:00:00Z", TRACKER, "ready");
  set(files, "2026-12-04T00:00:00Z", "product/specs/shop/issues/04-other.md", "needs-decision");
  set(files, "2026-12-04T01:00:00Z", "product/specs/shop/issues/04-other.md", "ready");
  const seen = measure(world({ privateRepo: files }), WEEK, NOW);
  assert.equal(seen.code, 0, seen.errors);
  assert.deepEqual(spans(seen), [
    ["shop/04", "2026-12-03T08:00:00Z", "2026-12-03T12:00:00Z", "4.00"],
    ["product/shop/04", "2026-12-04T00:00:00Z", "2026-12-04T01:00:00Z", "1.00"],
  ]);
  assert.doesNotMatch(seen.text, /checkout|other|Secret|Private/);
});

test("public ticket history is read, and a ticket set twice waited twice", () => {
  const files = publicRepo();
  set(files, "2026-12-03T00:00:00Z", SCRATCH, "needs-decision");
  set(files, "2026-12-03T01:00:00Z", SCRATCH, "ready");
  set(files, "2026-12-09T00:00:00Z", SCRATCH, "needs-decision");
  set(files, "2026-12-09T05:00:00Z", SCRATCH, "ready");
  set(files, "2026-12-08T23:00:00Z", "reports/shop/issues/04-checkout.md", "needs-decision");
  assert.deepEqual(spans(measure(world({ publicRepo: files }), WEEK, NOW)), [
    ["shop/04", "2026-12-03T00:00:00Z", "2026-12-03T01:00:00Z", "1.00"],
  ]);
});

test("a ticket still waiting counts to the time of measuring", () => {
  const files = privateRepo();
  set(files, "2026-12-08T00:00:00Z", TRACKER, "needs-decision");
  assert.deepEqual(spans(measure(world({ privateRepo: files }), WEEK, NOW)), [
    ["shop/04", "2026-12-08T00:00:00Z", "2026-12-10T00:00:00Z (open)", "48.00"],
  ]);
});

test("a ticket copied from the public folder to the private one is one matter", () => {
  const was = publicRepo();
  const files = privateRepo();
  set(was, "2026-12-03T00:00:00Z", SCRATCH, "needs-decision");
  set(files, "2026-12-03T02:00:00Z", TRACKER, "needs-decision");
  was.commit("2026-12-03T03:00:00Z", { remove: [SCRATCH] });
  set(files, "2026-12-03T05:00:00Z", TRACKER, "ready");
  const given = world({ publicRepo: was, privateRepo: files });
  assert.deepEqual(spans(measure(given, WEEK, NOW)), [
    ["shop/04", "2026-12-03T00:00:00Z", "2026-12-03T05:00:00Z", "5.00"],
  ]);
});

test("a stale public copy that catches up later adds nothing", () => {
  const was = publicRepo();
  const files = privateRepo();
  set(was, "2026-12-03T00:00:00Z", SCRATCH, "needs-decision");
  set(files, "2026-12-03T02:00:00Z", TRACKER, "needs-decision");
  set(files, "2026-12-03T05:00:00Z", TRACKER, "ready");
  set(was, "2026-12-04T00:00:00Z", SCRATCH, "merged");
  const seen = measure(world({ publicRepo: was, privateRepo: files }), WEEK, NOW);
  assert.deepEqual(seen.ids, ["shop/04"]);
  assert.deepEqual(seen.notMeasured, []);
});

test("an edit that leaves the status alone does not set it again", () => {
  const was = publicRepo();
  const files = privateRepo();
  set(was, "2026-12-03T00:00:00Z", SCRATCH, "needs-decision");
  set(files, "2026-12-03T02:00:00Z", TRACKER, "needs-decision");
  set(files, "2026-12-03T05:00:00Z", TRACKER, "ready");
  was.commit("2026-12-04T00:00:00Z", {
    write: { [SCRATCH]: `${ticket("needs-decision")}\nA later note.\n` },
  });
  const seen = measure(world({ publicRepo: was, privateRepo: files }), WEEK, NOW);
  assert.deepEqual(spans(seen), [
    ["shop/04", "2026-12-03T00:00:00Z", "2026-12-03T05:00:00Z", "5.00"],
  ]);
});

test("a removed ticket stops waiting, and a renumbered one keeps its start", () => {
  const files = privateRepo();
  set(files, "2026-12-03T00:00:00Z", TRACKER, "needs-decision");
  set(files, "2026-12-03T00:00:00Z", "tracker/shop/issues/05-gone.md", "needs-decision");
  files.commit("2026-12-03T02:00:00Z", {
    rename: { [TRACKER]: "tracker/shop/issues/09-checkout.md" },
    remove: ["tracker/shop/issues/05-gone.md"],
  });
  set(files, "2026-12-03T03:00:00Z", "tracker/shop/issues/09-checkout.md", "ready");
  assert.deepEqual(spans(measure(world({ privateRepo: files }), WEEK, NOW)), [
    ["shop/05", "2026-12-03T00:00:00Z", "2026-12-03T02:00:00Z", "2.00"],
    ["shop/09", "2026-12-03T00:00:00Z", "2026-12-03T03:00:00Z", "3.00"],
  ]);
});

test("a ticket file named by date shows no words from its name", () => {
  const files = privateRepo();
  const path = "tracker/triage/issues/2026-12-03-the-payment-bug.md";
  set(files, "2026-12-03T00:00:00Z", path, "needs-decision");
  const seen = measure(world({ privateRepo: files }), WEEK, NOW);
  assert.match(seen.ids[0], /^triage\/2026-12-03#[0-9a-f]{6}$/);
  assert.doesNotMatch(seen.text, /payment/);
});

test("an issue waits from the status event that sets Needs decision to the one that leaves", () => {
  const given = world({
    issues: [
      issue(12, [
        ["2026-12-03T00:00:00Z", "Ready", "Needs decision"],
        ["2026-12-03T06:00:00Z", "Needs decision", "Ready"],
      ]),
      issue(13, [["2026-12-08T00:00:00Z", "", "Needs decision"]]),
      issue(14, [["2026-12-04T00:00:00Z", "", "Needs decision"]], {
        closedAt: "2026-12-04T02:00:00Z",
      }),
    ],
  });
  assert.deepEqual(spans(measure(given, WEEK, NOW)), [
    ["#12", "2026-12-03T00:00:00Z", "2026-12-03T06:00:00Z", "6.00"],
    ["#14", "2026-12-04T00:00:00Z", "2026-12-04T02:00:00Z", "2.00"],
    ["#13", "2026-12-08T00:00:00Z", "2026-12-10T00:00:00Z (open)", "48.00"],
  ]);
});

test("issues past the first page of the query are measured", () => {
  const issues = Array.from({ length: 51 }, (_, i) =>
    issue(i + 1, [["2026-12-03T00:00:00Z", "", "Needs decision"]]),
  );
  assert.equal(measure(world({ issues }), WEEK, NOW).rows.length, 51);
});

test("the list from old reference to issue joins file and issue into one matter", () => {
  const files = privateRepo();
  set(files, "2026-12-03T00:00:00Z", TRACKER, "needs-decision");
  files.commit("2026-12-03T04:00:00Z", { remove: [TRACKER] });
  const issues = [
    issue(12, [
      ["2026-12-03T04:00:00Z", "", "Needs decision"],
      ["2026-12-03T10:00:00Z", "Needs decision", "Ready"],
    ]),
  ];
  const joined = measure(world({ privateRepo: files, issues }), [...WEEK, "--map", "map.json"], {
    ...NOW,
    files: { "map.json": '{ "shop/04": 12 }' },
  });
  assert.deepEqual(spans(joined), [
    ["shop/04", "2026-12-03T00:00:00Z", "2026-12-03T10:00:00Z", "10.00"],
  ]);
  const apart = measure(world({ privateRepo: files, issues }), WEEK, NOW);
  assert.deepEqual(apart.ids, ["#12", "shop/04"]);
});

test("a ticket that left Needs decision with no start found is listed as not measured", () => {
  const given = world({
    issues: [issue(12, [["2026-12-03T06:00:00Z", "Needs decision", "Ready"]])],
  });
  const seen = measure(given, WEEK, NOW);
  assert.deepEqual(seen.rows, []);
  assert.deepEqual(seen.notMeasured, [
    ["needs-decision", "#12", "it left Needs decision, but nothing records when it was set"],
  ]);
});

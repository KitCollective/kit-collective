import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ask,
  green,
  issue,
  measure,
  pull,
  quietRepository,
  repository,
  ticket,
  workflowRun,
  world,
} from "./waiting-time-world.mjs";

const WEEK = ["2026-12-02"];
const NOW = { now: "2026-12-20T00:00:00Z" };

/** Every included source with a matter that ended before, inside and after the seven days. */
function everySource(extra = {}) {
  const privateRepo = quietRepository("tracker");
  const path = "tracker/shop/issues/04-checkout.md";
  const set = (at, status) => privateRepo.commit(at, { write: { [path]: ticket(status) } });
  set("2026-12-01T00:00:00Z", "needs-decision");
  set("2026-12-01T01:00:00Z", "ready");
  set("2026-12-04T00:00:00Z", "needs-decision");
  set("2026-12-04T08:00:00Z", "ready");
  set("2026-12-09T00:00:00Z", "needs-decision");
  set("2026-12-09T01:00:00Z", "ready");
  const pulls = [
    pull(1, "2026-12-01T10:00:00Z"),
    pull(2, "2026-12-03T10:00:00Z"),
    pull(3, "2026-12-09T10:00:00Z"),
  ];
  return world({
    privateRepo,
    pulls,
    checks: [
      ...green("head1", "2026-12-01T09:00:00Z"),
      ...green("head2", "2026-12-03T08:00:00Z"),
      ...green("head3", "2026-12-09T09:00:00Z"),
    ],
    runs: [
      workflowRun("run-1", [
        ask("early", "2026-12-01T00:00:00Z", "2026-12-01T01:00:00Z"),
        ask("decision", "2026-12-05T00:00:00Z", "2026-12-05T04:00:00Z"),
        ask("late", "2026-12-09T00:00:00Z", "2026-12-09T01:00:00Z"),
      ]),
    ],
    ...extra,
  });
}

test("it prints the week's matters, the median and the count per source", () => {
  const seen = measure(everySource(), WEEK, NOW);
  assert.equal(seen.code, 0, seen.errors);
  assert.deepEqual(seen.text.split("\n"), [
    "Waiting time 2026-12-02 to 2026-12-08 (Europe/Lisbon), measured 2026-12-20T00:00:00Z",
    "source  id  start  end  hours",
    "merges  #2  2026-12-03T08:00:00Z  2026-12-03T10:00:00Z  2.00",
    "questions  run-1/decision  2026-12-05T00:00:00Z  2026-12-05T04:00:00Z  4.00",
    "needs-decision  shop/04  2026-12-04T00:00:00Z  2026-12-04T08:00:00Z  8.00",
    "",
    "median hours: 4.00 (3 matters)",
    "merges: 1 measured, 0 not measured",
    "questions: 1 measured, 0 not measured",
    "needs-decision: 1 measured, 0 not measured",
    "sources used: merges, questions, needs-decision",
    "sources left out: none",
    "",
    "not measured:",
  ]);
});

const FAILURES = {
  merges: {
    "the branch rules cannot be read": {
      failing: (_command, args) => args[1]?.includes("/rules/"),
    },
    "a head's checks cannot be read": {
      failing: (_command, args) => args[1]?.includes("/check-runs"),
    },
    "the rules name no required check": { rules: [{ type: "deletion" }] },
  },
  questions: {
    "T3 does not answer": { failing: (command) => command === "t3" },
    "T3 has no kc-issue run at all": { runs: [] },
    "the run list is full": {
      runs: Array.from({ length: 500 }, (_, i) => workflowRun(`run-${i}`, [])),
    },
  },
  "needs-decision": {
    "git cannot show the history": {
      failing: (_command, args) => args.includes("log"),
    },
    "a repository holds no ticket file": { privateRepo: emptyRepository() },
    "the issue events cannot be read": {
      failing: (_command, args) => args[1] === "graphql",
    },
    "the sign-in sees no Project": { projects: 0 },
    "an issue has more events than were read": {
      issues: [{ ...issue(1, []), timelineItems: { pageInfo: { hasNextPage: true }, nodes: [] } }],
    },
  },
};

function emptyRepository() {
  const repo = repository();
  repo.commit("2026-12-01T00:00:00Z", { write: { "README.md": "none\n" } });
  return repo;
}

for (const [source, ways] of Object.entries(FAILURES)) {
  test(`when ${source} cannot be read the run stops, names it and prints nothing`, () => {
    for (const [way, given] of Object.entries(ways)) {
      const seen = measure(everySource(given), WEEK, NOW);
      assert.equal(seen.code, 1, way);
      assert.match(seen.errors, new RegExp(`^could not read ${source}: `), way);
      assert.equal(seen.text, "", way);
    }
  });
}

test("a source left out is not read, and the output names what was used", () => {
  const given = everySource({ failing: (command) => command === "t3", projects: 0 });
  const seen = measure(
    given,
    [...WEEK, "--leave-out", "questions", "--leave-out", "needs-decision"],
    NOW,
  );
  assert.equal(seen.code, 0, seen.errors);
  assert.deepEqual(seen.ids, ["#2"]);
  assert.match(seen.text, /^sources used: merges$/m);
  assert.match(seen.text, /^sources left out: questions, needs-decision$/m);
  assert.deepEqual(
    given.calls.filter(([command, , second]) => command !== "gh" || second === "-f"),
    [],
  );
});

test("with merges left out, a merge Question is measured as a question", () => {
  const given = world({
    pulls: [pull(7, "2026-12-03T12:00:00Z")],
    runs: [workflowRun("run-1", [ask("merge-7", "2026-12-03T09:00:00Z", "2026-12-03T11:00:00Z")])],
  });
  const seen = measure(given, [...WEEK, "--leave-out", "merges"], NOW);
  assert.deepEqual(seen.ids, ["run-1/merge-7"]);
  assert.equal(given.calls.filter(([, , path]) => path?.includes("/pulls")).length, 0);
});

test("an unknown source to leave out is refused", () => {
  const given = everySource();
  const seen = measure(given, [...WEEK, "--leave-out", "threads"], NOW);
  assert.equal(seen.code, 2);
  assert.deepEqual(given.calls, []);
});

/** The reads the script may make, written out here and not taken from the script. */
function isListedRead([command, ...args]) {
  const line = args.join(" ");
  if (command === "t3") return /^workflow (list|show [\w-]+) --json$/.test(line);
  if (command === "git") {
    return /^-c core\.quotepath=false -C \S+ (ls-remote origin refs\/heads\/[\w-]+|log --reverse )/.test(
      line,
    );
  }
  if (command !== "gh" || args[0] !== "api") return false;
  if (args[1] !== "graphql") return args.length === 2 && /^repos\/acme\/shop\//.test(args[1]);
  const fields = args.slice(2);
  return (
    fields.every((field, i) => (i % 2 === 0 ? field === "-f" : /^\w+=/.test(field))) &&
    fields[1].startsWith("query=query(") &&
    !/\bmutation\b/.test(fields[1])
  );
}

test("the script calls only the listed reads", () => {
  const issues = Array.from({ length: 51 }, (_, i) => issue(i + 1, []));
  const given = everySource({
    issues,
    runs: [workflowRun("run-1", [ask("merge-9", "2026-12-05T00:00:00Z")])],
  });
  assert.equal(measure(given, WEEK, NOW).code, 0);
  assert.deepEqual(
    given.calls.filter((call) => !isListedRead(call)),
    [],
  );
  const kinds = new Set(
    given.calls.map(([command, first, second]) =>
      command === "gh" ? `gh ${second === "graphql" ? second : "rest"}` : `${command} ${first}`,
    ),
  );
  assert.deepEqual([...kinds].sort(), ["gh graphql", "gh rest", "git -c", "t3 workflow"]);
});

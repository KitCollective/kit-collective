import { describe, expect, test } from "vitest";
import {
  decideStarts,
  MAX_BUILDS_PER_MACHINE,
  type RunningRun,
  type StartCandidate,
  type StartState,
} from "../../src/start-rule/index.js";

function ticket(id: string, overrides: Partial<StartCandidate> = {}): StartCandidate {
  return {
    id,
    status: "ready",
    blockedBy: [],
    writeScope: [`apps/${id}/**`],
    readySince: 1_000,
    ...overrides,
  };
}

function run(ticketId: string, machine: string, overrides: Partial<RunningRun> = {}): RunningRun {
  return { ticketId, machine, writeScope: [`apps/${ticketId}/**`], ...overrides };
}

function state(overrides: Partial<StartState> = {}): StartState {
  return {
    enabled: true,
    machines: [{ name: "t3-kc", capacity: 2 }],
    tickets: [],
    runs: [],
    ...overrides,
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

describe("decideStarts starts", () => {
  test("a ready ticket with no blocker, its own scope and a free place starts on that machine", () => {
    expect(decideStarts(state({ tickets: [ticket("a")] }))).toEqual({
      starts: [{ ticketId: "a", machine: "t3-kc" }],
      skipped: [],
    });
  });

  test("nothing, given no tickets", () => {
    expect(decideStarts(state())).toEqual({ starts: [], skipped: [] });
  });

  test("an attention ticket exactly like any other, and the decision grants no merge", () => {
    const decision = decideStarts(state({ tickets: [ticket("a", { risk: "attention" })] }));

    expect(decision).toEqual({ starts: [{ ticketId: "a", machine: "t3-kc" }], skipped: [] });
    expect(Object.keys(decision.starts[0] ?? {}).sort()).toEqual(["machine", "ticketId"]);
  });
});

describe("decideStarts reasons for not starting", () => {
  test("switch off: nothing starts and every ticket says so", () => {
    expect(
      decideStarts(
        state({ enabled: false, tickets: [ticket("a"), ticket("b", { status: "draft" })] }),
      ),
    ).toEqual({
      starts: [],
      skipped: [
        { ticketId: "a", reason: { kind: "switch-off" } },
        { ticketId: "b", reason: { kind: "switch-off" } },
      ],
    });
  });

  test("not ready names the status", () => {
    expect(decideStarts(state({ tickets: [ticket("a", { status: "in-progress" })] }))).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "not-ready", status: "in-progress" } }],
    });
  });

  test("held after a stop or a failed run", () => {
    expect(decideStarts(state({ tickets: [ticket("a", { held: true })] }))).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "held" } }],
    });
  });

  test("already running, so it does not start twice", () => {
    expect(
      decideStarts(state({ tickets: [ticket("a")], runs: [run("a", "t3-kc", { waiting: true })] })),
    ).toEqual({ starts: [], skipped: [{ ticketId: "a", reason: { kind: "already-running" } }] });
  });

  test("blocked names the open blockers", () => {
    expect(decideStarts(state({ tickets: [ticket("a", { blockedBy: ["x", "y"] })] }))).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "blocked", blockers: ["x", "y"] } }],
    });
  });

  test("no write scope", () => {
    expect(decideStarts(state({ tickets: [ticket("a", { writeScope: [] })] }))).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "no-write-scope" } }],
    });
  });

  test("write scope overlaps a running run, whatever its ticket's status", () => {
    expect(
      decideStarts(
        state({
          tickets: [ticket("a", { writeScope: ["apps/sam/src/x.ts"] })],
          runs: [run("r", "t3-kc", { writeScope: ["apps/sam/**"], waiting: true })],
        }),
      ),
    ).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "write-scope-overlap", with: "r" } }],
    });
  });

  test("write scope overlaps a run that is not waiting, such as an open pull request", () => {
    expect(
      decideStarts(
        state({
          machines: [{ name: "t3-kc", capacity: 2 }],
          tickets: [ticket("a", { writeScope: ["apps/sam/src/x.ts"] })],
          runs: [run("pr-1", "t3-kc", { writeScope: ["apps/sam/**"] })],
        }),
      ),
    ).toEqual({
      starts: [],
      skipped: [{ ticketId: "a", reason: { kind: "write-scope-overlap", with: "pr-1" } }],
    });
  });

  test("write scope overlaps a ticket chosen earlier in the same pass", () => {
    expect(
      decideStarts(
        state({
          machines: [{ name: "t3-kc", capacity: 2 }],
          tickets: [
            ticket("a", { writeScope: ["apps/sam/**"] }),
            ticket("b", { writeScope: ["apps/sam/src/*.ts"] }),
          ],
        }),
      ),
    ).toEqual({
      starts: [{ ticketId: "a", machine: "t3-kc" }],
      skipped: [{ ticketId: "b", reason: { kind: "write-scope-overlap", with: "a" } }],
    });
  });

  test("no capacity when every machine is full", () => {
    expect(
      decideStarts(
        state({ tickets: [ticket("a")], runs: [run("r1", "t3-kc"), run("r2", "t3-kc")] }),
      ),
    ).toEqual({ starts: [], skipped: [{ ticketId: "a", reason: { kind: "no-capacity" } }] });
  });

  test.each([
    ["switch-off before not-ready", { enabled: false }, { status: "draft" }, "switch-off"],
    ["not-ready before held", {}, { status: "draft", held: true }, "not-ready"],
    ["held before already-running", { runs: [run("a", "t3-kc")] }, { held: true }, "held"],
    [
      "already-running before blocked",
      { runs: [run("a", "t3-kc")] },
      { blockedBy: ["x"] },
      "already-running",
    ],
    ["blocked before no-write-scope", {}, { blockedBy: ["x"], writeScope: [] }, "blocked"],
    [
      "no-write-scope before no-capacity",
      { runs: [run("r1", "t3-kc"), run("r2", "t3-kc")] },
      { writeScope: [] },
      "no-write-scope",
    ],
    [
      "write-scope-overlap before no-capacity",
      { runs: [run("r1", "t3-kc", { writeScope: ["apps/a/**"] }), run("r2", "t3-kc")] },
      {},
      "write-scope-overlap",
    ],
  ] as const)(
    "reports the first failing check: %s",
    (_name, stateOverrides, ticketOverrides, kind) => {
      const decision = decideStarts(
        state({ ...stateOverrides, tickets: [ticket("a", ticketOverrides)] }),
      );

      expect(decision.starts).toEqual([]);
      expect(decision.skipped.map((skip) => skip.reason.kind)).toEqual([kind]);
    },
  );

  test("a skipped ticket holds nothing: a lower one with the same scope still starts", () => {
    expect(
      decideStarts(
        state({
          tickets: [
            ticket("a", { writeScope: ["apps/sam/**"], urgency: "urgent", blockedBy: ["x"] }),
            ticket("b", { writeScope: ["apps/sam/**"] }),
          ],
        }),
      ).starts,
    ).toEqual([{ ticketId: "b", machine: "t3-kc" }]);
  });
});

describe("decideStarts order", () => {
  const oneMachine = [{ name: "t3-kc", capacity: 9 }];

  function startedOrder(tickets: readonly StartCandidate[]): readonly string[] {
    return decideStarts(
      state({ machines: [...oneMachine, { name: "pc", capacity: 9 }], tickets }),
    ).starts.map((start) => start.ticketId);
  }

  test("urgency first: urgent, then normal, then later", () => {
    expect(
      startedOrder([
        ticket("a", { urgency: "later", readySince: 1 }),
        ticket("b", { urgency: "normal", readySince: 2 }),
        ticket("c", { urgency: "urgent", readySince: 3 }),
      ]),
    ).toEqual(["c", "b", "a"]);
  });

  test("no urgency counts as normal", () => {
    expect(
      startedOrder([
        ticket("a", { urgency: "later", readySince: 1 }),
        ticket("b", { readySince: 3 }),
        ticket("c", { urgency: "normal", readySince: 2 }),
      ]),
    ).toEqual(["c", "b", "a"]);
  });

  test("then the ticket that has been ready longest", () => {
    expect(
      startedOrder([ticket("a", { readySince: 20 }), ticket("b", { readySince: 10 })]),
    ).toEqual(["b", "a"]);
  });

  test("then ticket id", () => {
    expect(startedOrder([ticket("b"), ticket("a")])).toEqual(["a", "b"]);
  });

  test("decides who gets the last place", () => {
    expect(
      decideStarts(
        state({
          tickets: [
            ticket("a", { urgency: "later" }),
            ticket("b"),
            ticket("c", { urgency: "urgent" }),
          ],
        }),
      ),
    ).toEqual({
      starts: [
        { ticketId: "c", machine: "t3-kc" },
        { ticketId: "b", machine: "t3-kc" },
      ],
      skipped: [{ ticketId: "a", reason: { kind: "no-capacity" } }],
    });
  });
});

describe("decideStarts capacity per machine", () => {
  test(`never more than ${MAX_BUILDS_PER_MACHINE} builds on a machine, even when its setting says more`, () => {
    expect(MAX_BUILDS_PER_MACHINE).toBe(2);
    expect(
      decideStarts(
        state({
          machines: [{ name: "harness", capacity: 3 }],
          tickets: [ticket("a"), ticket("b"), ticket("c")],
        }),
      ),
    ).toEqual({
      starts: [
        { ticketId: "a", machine: "harness" },
        { ticketId: "b", machine: "harness" },
      ],
      skipped: [{ ticketId: "c", reason: { kind: "no-capacity" } }],
    });
  });

  test("keeps a smaller setting", () => {
    expect(
      decideStarts(
        state({ machines: [{ name: "mac", capacity: 1 }], tickets: [ticket("a"), ticket("b")] }),
      ).starts,
    ).toEqual([{ ticketId: "a", machine: "mac" }]);
  });

  test("a run waiting on a question frees its place", () => {
    expect(
      decideStarts(
        state({
          tickets: [ticket("a")],
          runs: [run("r1", "t3-kc"), run("r2", "t3-kc", { waiting: true })],
        }),
      ).starts,
    ).toEqual([{ ticketId: "a", machine: "t3-kc" }]);
  });

  test("places on the machine with the most free places", () => {
    expect(
      decideStarts(
        state({
          machines: [
            { name: "t3-kc", capacity: 2 },
            { name: "pc", capacity: 2 },
          ],
          tickets: [ticket("a")],
          runs: [run("r1", "t3-kc")],
        }),
      ).starts,
    ).toEqual([{ ticketId: "a", machine: "pc" }]);
  });

  test("a tie goes to the machine listed first, and starts in this pass count", () => {
    expect(
      decideStarts(
        state({
          machines: [
            { name: "t3-kc", capacity: 2 },
            { name: "pc", capacity: 2 },
          ],
          tickets: [ticket("a"), ticket("b"), ticket("c")],
        }),
      ).starts,
    ).toEqual([
      { ticketId: "a", machine: "t3-kc" },
      { ticketId: "b", machine: "pc" },
      { ticketId: "c", machine: "t3-kc" },
    ]);
  });
});

describe("decideStarts is pure", () => {
  test("does not change its input and gives the same answer twice", () => {
    const input = deepFreeze(
      state({
        machines: [
          { name: "t3-kc", capacity: 2 },
          { name: "pc", capacity: 3 },
        ],
        tickets: [
          ticket("b", { urgency: "urgent" }),
          ticket("a", { readySince: 5 }),
          ticket("c", { blockedBy: ["a"] }),
        ],
        runs: [run("r", "pc")],
      }),
    );

    const first = decideStarts(input);

    expect(decideStarts(input)).toEqual(first);
    expect(first.starts).toHaveLength(2);
  });
});

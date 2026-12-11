import { describe, expect, test } from "vitest";
import { fakeClock, fakeGitHub, fakeSlack, fakeT3 } from "./support/index.js";

describe("fakeClock", () => {
  test("stands still until it is set or advanced", () => {
    const clock = fakeClock(new Date("2026-12-11T09:00:00Z"));

    expect(clock.now()).toEqual(new Date("2026-12-11T09:00:00Z"));
    clock.advance(1_500);
    expect(clock.now()).toEqual(new Date("2026-12-11T09:00:01.500Z"));
    clock.set(new Date("2027-01-01T00:00:00Z"));
    expect(clock.now()).toEqual(new Date("2027-01-01T00:00:00Z"));
  });

  test("hands out a copy, so a caller cannot move it", () => {
    const clock = fakeClock(new Date("2026-12-11T09:00:00Z"));
    clock.now().setFullYear(2030);

    expect(clock.now()).toEqual(new Date("2026-12-11T09:00:00Z"));
  });
});

describe("fakeSlack", () => {
  test("records each posted message in order, with a distinct timestamp", async () => {
    const slack = fakeSlack();

    const first = await slack.postMessage({ channel: "C0123ABCD45", text: "one" });
    const second = await slack.postMessage({ channel: "C0123ABCD45", text: "two" });

    expect(first.ts).not.toBe(second.ts);
    expect(slack.posted).toEqual([
      { channel: "C0123ABCD45", text: "one", ts: first.ts },
      { channel: "C0123ABCD45", text: "two", ts: second.ts },
    ]);
  });
});

describe("fakeGitHub", () => {
  const opened = { deliveryId: "d-1", action: "opened", number: 12, headSha: "abc123" } as const;

  test("hands out each emitted pull request event once, in order", () => {
    const github = fakeGitHub();
    github.emit(opened);
    github.emit({ ...opened, deliveryId: "d-2", action: "synchronize", headSha: "def456" });

    expect(github.takeEvents().map((event) => event.deliveryId)).toEqual(["d-1", "d-2"]);
    expect(github.takeEvents()).toEqual([]);
  });

  test("redelivers an earlier event with the same delivery id, as GitHub does", () => {
    const github = fakeGitHub();
    github.emit(opened);
    github.takeEvents();

    github.redeliver("d-1");

    expect(github.takeEvents()).toEqual([opened]);
  });

  test("refuses to redeliver an event it never sent", () => {
    expect(() => fakeGitHub().redeliver("d-404")).toThrow("no delivery d-404");
  });
});

describe("fakeT3", () => {
  test("lists its machines and records the sessions started on them", async () => {
    const t3 = fakeT3([
      { name: "harness", capacity: 3 },
      { name: "mac", capacity: 1 },
    ]);

    const session = await t3.startSession({ machine: "mac", ticket: "sam-02" });

    expect(t3.machines().map((machine) => machine.name)).toEqual(["harness", "mac"]);
    expect(t3.sessions()).toEqual([{ id: session.id, machine: "mac", ticket: "sam-02" }]);
  });

  test("refuses a session on a machine it does not have", async () => {
    await expect(fakeT3([]).startSession({ machine: "pc", ticket: "sam-02" })).rejects.toThrow(
      "no machine pc",
    );
  });
});

import { describe, expect, test } from "vitest";
import { CardInputError, type PullRequest, renderCard } from "../../src/cards/index.js";
import { ID_A, renamePr, THREAD_URL } from "./fixtures.js";

/** A value of the wrong type, as plain JavaScript or a parsed payload could hand the renderer. */
function untyped<T>(value: unknown): T {
  // SAFETY: none on purpose; these tests check that the renderer rejects such values at run time.
  return value as T;
}

/** Calls `render`, expects a CardInputError for `field`, and returns it. */
function rejection(render: () => unknown, field: string): CardInputError {
  try {
    render();
  } catch (error) {
    if (!(error instanceof CardInputError)) throw error;
    expect(error.field).toBe(field);
    return error;
  }
  throw new Error(`expected a CardInputError for ${field}`);
}

/** The error names the field and the rule, never the value. */
function expectNoEcho(error: CardInputError, value: unknown) {
  const shown = `${String(error)} ${error.message} ${error.field} ${JSON.stringify(error)} ${error.stack ?? ""}`;
  expect(shown).not.toContain(String(value));
}

const BAD_IDS: unknown[] = [
  "",
  "abc123",
  "ENG-17aaaaaaaaaaaaaaaaaaaa",
  "U012ABCDE0000000000000000",
  "Q7M2X9K4W8Z1R5T3Y6P0B2C8",
  "q7m2x9k4w8z1r5t3 y6p0b2c8",
  "q7m2x9k4w8z1r5t3-y6p0b2c8",
  "<!channel>q7m2x9k4w8z1r5t3y6p0",
  "a".repeat(65),
  4711,
  undefined,
];

describe("an opaque id that is not one", () => {
  test.each(BAD_IDS)("%j is rejected wherever an id goes", (bad) => {
    const id = untyped<string>(bad);
    rejection(
      () => renderCard("needs-you", { entries: [{ kind: "merge", id, pullRequest: renamePr }] }),
      "entries[0].id",
    );
    rejection(
      () =>
        renderCard("needs-you", {
          entries: [{ kind: "decision", id, options: ["a"], threadUrl: THREAD_URL }],
        }),
      "entries[0].id",
    );
    rejection(
      () => renderCard("needs-you", { entries: [{ kind: "your-step", id }] }),
      "entries[0].id",
    );
    rejection(() => renderCard("running", { entries: [{ id: ID_A }, { id }] }), "entries[1].id");
    rejection(() => renderCard("problem", { problem: "stuck", id, threadUrl: THREAD_URL }), "id");
  });

  test("is rejected also past the tenth entry, which the card does not show", () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({ id: index === 11 ? "bad" : ID_A }));
    rejection(() => renderCard("running", { entries }), "entries[11].id");
  });

  test("the error does not repeat the id", () => {
    const leaked = "secretmarker<!channel>";
    expectNoEcho(
      rejection(() => renderCard("running", { entries: [{ id: leaked }] }), "entries[0].id"),
      leaked,
    );
  });

  test("ids of 20 to 64 lower case letters and digits are accepted", () => {
    for (const id of ["a".repeat(20), "0123456789abcdefghij", "z9".repeat(32)]) {
      expect(renderCard("running", { entries: [{ id }] })).not.toBeNull();
    }
  });
});

const doneWith = (pullRequest: PullRequest) => () =>
  renderCard("done-since-last", { entries: [{ pullRequest }] });

describe("a pull request that cannot be linked safely", () => {
  test.each([
    "KitCollective",
    "KitCollective/kit-collective/extra",
    "../kit-collective",
    "owner/..",
    "owner/.",
    "-owner/repo",
    "evil.example/x?y=1",
    "https://github.com/a/b",
    "a b/c",
    "owner/repo#frag",
    "",
  ])("repo %j is rejected", (repo) => {
    rejection(doneWith({ ...renamePr, repo }), "entries[0].pullRequest.repo");
  });

  test.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, "4711"])(
    "number %j is rejected",
    (number) => {
      rejection(
        doneWith({ ...renamePr, number: untyped<number>(number) }),
        "entries[0].pullRequest.number",
      );
    },
  );

  test("a title that is not text is rejected", () => {
    rejection(
      doneWith({ ...renamePr, title: untyped<string>(4711) }),
      "entries[0].pullRequest.title",
    );
  });

  test("an outside-run or merge pull request is checked too, before its link is built", () => {
    const pullRequest = { ...renamePr, repo: "evil.example/x?y=1" };
    rejection(
      () => renderCard("needs-you", { entries: [{ kind: "outside-run", pullRequest }] }),
      "entries[0].pullRequest.repo",
    );
    rejection(
      () => renderCard("needs-you", { entries: [{ kind: "merge", id: ID_A, pullRequest }] }),
      "entries[0].pullRequest.repo",
    );
  });

  test("the error does not repeat the repo or the number", () => {
    expectNoEcho(
      rejection(doneWith({ ...renamePr, repo: "secretmarker" }), "entries[0].pullRequest.repo"),
      "secretmarker",
    );
    expectNoEcho(
      rejection(doneWith({ ...renamePr, number: 987654.5 }), "entries[0].pullRequest.number"),
      "987654.5",
    );
  });

  test("owner and repository names GitHub allows are accepted", () => {
    for (const repo of [
      "a/b",
      "Kit-Collective/kit.collective_2",
      `${"o".repeat(39)}/${"r".repeat(100)}`,
    ]) {
      expect(doneWith({ ...renamePr, repo })()).not.toBeNull();
    }
  });
});

describe("a thread link that is not https", () => {
  test.each([
    ["http", "http://example.slack.com/archives/C0123456789/p1"],
    ["javascript", "javascript:alert(1)"],
    ["another scheme", "slack://channel?id=C0123456789"],
    ["not a url", "not a url"],
    ["empty", ""],
    ["longer than Slack's 3000", `https://example.slack.com/${"a".repeat(3000)}`],
  ])("%s is rejected for a decision and a stuck run", (_name, threadUrl) => {
    rejection(
      () =>
        renderCard("needs-you", {
          entries: [{ kind: "decision", id: ID_A, options: [], threadUrl }],
        }),
      "entries[0].threadUrl",
    );
    rejection(() => renderCard("problem", { problem: "stuck", id: ID_A, threadUrl }), "threadUrl");
  });

  test("the error does not repeat the link", () => {
    const leaked = "http://secretmarker.example/x";
    expectNoEcho(
      rejection(
        () => renderCard("problem", { problem: "stuck", id: ID_A, threadUrl: leaked }),
        "threadUrl",
      ),
      leaked,
    );
  });
});

describe("decision options", () => {
  test("an option that is not text is rejected", () => {
    rejection(
      () =>
        renderCard("needs-you", {
          entries: [
            {
              kind: "decision",
              id: ID_A,
              options: ["ok", untyped<string>(3)],
              threadUrl: THREAD_URL,
            },
          ],
        }),
      "entries[0].options[1]",
    );
  });
});

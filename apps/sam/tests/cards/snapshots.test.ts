import { describe, expect, test } from "vitest";
import { renderCard } from "../../src/cards/index.js";
import { fixPr, ID_A, ID_B, ID_C, renamePr, THREAD_URL } from "./fixtures.js";

/**
 * One committed snapshot per card type, under snapshots/, so a reviewer sees the exact JSON
 * Slack gets. Paste a file's blocks into Slack's Block Kit Builder to see the card.
 */
const cards = {
  "needs-you": renderCard("needs-you", {
    entries: [
      { kind: "merge", id: ID_A, pullRequest: renamePr },
      {
        kind: "decision",
        id: ID_B,
        options: ["Behold navnet", "Omdøb", "Udskyd"],
        threadUrl: THREAD_URL,
        pullRequest: fixPr,
      },
      { kind: "decision", id: ID_C, options: ["a", "b", "c", "d"], threadUrl: THREAD_URL },
      { kind: "your-step", id: ID_A },
      { kind: "outside-run", pullRequest: fixPr },
    ],
  }),
  running: renderCard("running", { entries: [{ id: ID_A, pullRequest: renamePr }, { id: ID_B }] }),
  "done-since-last": renderCard("done-since-last", {
    entries: [{ pullRequest: renamePr }, { pullRequest: fixPr }],
  }),
  problem: [
    renderCard("problem", {
      problem: "stuck",
      id: ID_C,
      threadUrl: THREAD_URL,
      pullRequest: fixPr,
    }),
    renderCard("problem", { problem: "mac-not-answering" }),
    renderCard("problem", { problem: "notice" }),
  ],
};

describe("snapshots", () => {
  test.each(Object.entries(cards))("%s", async (type, card) => {
    await expect(`${JSON.stringify(card, null, 2)}\n`).toMatchFileSnapshot(
      `./snapshots/${type}.json`,
    );
  });
});

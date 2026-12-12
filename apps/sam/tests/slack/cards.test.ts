import { afterEach, describe, expect, test } from "vitest";
import { renderCard } from "../../src/cards/index.js";
import { type World, world } from "./harness.js";

const PR = {
  repo: "KitCollective/kit-collective",
  number: 4711,
  title: "Rename the catalog label",
};
const ID = "q7m2x9k4w8z1r5t3y6p0b2c8";

let w: World;
afterEach(() => w.close());

describe("Sam posts, updates and threads cards in the channel", () => {
  test("postCard posts the rendered card in the configured channel and returns its ts", async () => {
    w = world();
    const card = renderCard("needs-you", { entries: [{ kind: "merge", id: ID, pullRequest: PR }] });
    if (card === null) throw new Error("expected a card");

    const ts = await w.adapter.postCard(card);

    expect(w.slack.posted).toEqual([{ channel: "C0123ABCD45", ...card, ts }]);
    expect(JSON.stringify(w.slack.posted)).toContain("#4711 Rename the catalog label");
  });

  test("updateCard replaces the card in place", async () => {
    w = world();
    const card = renderCard("problem", { problem: "notice" });
    const ts = await w.adapter.postCard(card);
    const next = renderCard("problem", { problem: "mac-not-answering" });

    await w.adapter.updateCard(ts, next);

    expect(w.slack.updated).toEqual([{ channel: "C0123ABCD45", ts, ...next }]);
    expect(w.slack.posted).toHaveLength(1);
  });

  test("postInThread posts under the card", async () => {
    w = world();
    const card = renderCard("problem", { problem: "notice" });
    const ts = await w.adapter.postCard(card);

    const reply = await w.adapter.postInThread(ts, card);

    expect(w.slack.posted[1]).toEqual({ channel: "C0123ABCD45", ...card, threadTs: ts, ts: reply });
  });
});

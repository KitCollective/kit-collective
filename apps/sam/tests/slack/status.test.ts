import { afterEach, describe, expect, test } from "vitest";
import type { Block } from "../../src/cards/index.js";
import { changed, EMPTY_STATUS, envelope, fixedStatus, type World, world } from "./harness.js";

const PR = {
  repo: "KitCollective/kit-collective",
  number: 4711,
  title: "Rename the catalog label",
};
const ID = "q7m2x9k4w8z1r5t3y6p0b2c8";

let w: World;
afterEach(() => w.close());

function headings(blocks: readonly Block[] | undefined): string[] {
  return (blocks ?? []).flatMap((block) => (block.type === "header" ? [block.text.text] : []));
}

describe("asked for status, Sam answers the three groups in the channel", () => {
  test("/sam posts one message with Venter på dig, Kører and Færdigt siden sidst", async () => {
    w = world({
      status: fixedStatus({
        needsYou: [{ kind: "merge", id: ID, pullRequest: PR }],
        running: [{ id: ID, pullRequest: { ...PR, number: 4712 } }],
        doneSinceLast: [{ pullRequest: { ...PR, number: 4713 } }],
      }),
    });

    await w.deliver(envelope("slash-command-sam"));

    expect(w.slack.posted).toHaveLength(1);
    const [answer] = w.slack.posted;
    expect(answer?.channel).toBe("C0123ABCD45");
    expect(headings(answer?.blocks)).toEqual(["Venter på dig", "Kører", "Færdigt siden sidst"]);
    expect(answer?.text).toBe("Venter på dig: 1, Kører: 1, Færdigt siden sidst: 1");
  });

  test("a group with nothing in it still shows its heading", async () => {
    w = world({ status: fixedStatus(EMPTY_STATUS) });

    await w.deliver(envelope("slash-command-sam"));

    expect(headings(w.slack.posted[0]?.blocks)).toEqual([
      "Venter på dig",
      "Kører",
      "Færdigt siden sidst",
    ]);
    expect(w.slack.posted[0]?.text).toBe("Venter på dig: 0, Kører: 0, Færdigt siden sidst: 0");
  });

  test("block ids are unique in the answer, as Slack requires within one message", async () => {
    w = world({
      status: fixedStatus({
        needsYou: [{ kind: "merge", id: ID, pullRequest: PR }],
        running: [{ id: ID, pullRequest: PR }],
        doneSinceLast: [{ pullRequest: PR }],
      }),
    });

    await w.deliver(envelope("slash-command-sam"));

    const ids = (w.slack.posted[0]?.blocks ?? []).flatMap((block) =>
      block.type === "header" ? [] : [block.block_id],
    );
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("a mention of Sam with the word status answers the same", async () => {
    w = world();

    await w.deliver(envelope("app-mention-status"));

    expect(headings(w.slack.posted[0]?.blocks)).toEqual([
      "Venter på dig",
      "Kører",
      "Færdigt siden sidst",
    ]);
  });

  test("a mention of Sam without the word status posts nothing", async () => {
    w = world();

    await w.deliver(changed("app-mention-status", ["event", "text"], "<@U0SAMBOT001> hello"));

    expect(w.slack.posted).toEqual([]);
  });

  test("another slash command posts nothing", async () => {
    w = world();

    await w.deliver(changed("slash-command-sam", ["command"], "/status"));

    expect(w.slack.posted).toEqual([]);
  });
});

describe("a posted card shows a pull request title and number, never a private ticket's text", () => {
  test("the /sam answer carries #number and title, and nothing else the status source holds", async () => {
    const PRIVATE = "Private ticket body: the acceptance criteria say";
    const entry = { id: ID, pullRequest: PR, ticket: { id: "ENG-60", body: PRIVATE } };
    w = world({ status: fixedStatus({ ...EMPTY_STATUS, running: [entry] }) });

    await w.deliver(envelope("slash-command-sam"));

    const wire = JSON.stringify(w.slack.posted);
    expect(wire).toContain("#4711 Rename the catalog label");
    expect(wire).not.toContain(PRIVATE);
    expect(wire).not.toContain("ENG-60");
  });
});

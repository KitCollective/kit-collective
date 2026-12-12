import { describe, expect, test } from "vitest";
import { type ActionsBlock, type Block, type Card, renderCard } from "../../src/cards/index.js";
import { fixPr, ID_A, ID_B, ID_C, renamePr, THREAD_URL } from "./fixtures.js";

const PR_4711_URL = "https://github.com/KitCollective/kit-collective/pull/4711";

function text(value: string) {
  return { type: "plain_text", text: value, emoji: false };
}

function card(result: Card | null): Card {
  if (result === null) throw new Error("expected a card, got null");
  return result;
}

function actionsBlocks(blocks: Block[]): ActionsBlock[] {
  return blocks.filter((block): block is ActionsBlock => block.type === "actions");
}

describe("needs-you", () => {
  test("starts with the heading Venter på dig and counts its entries in the notification text", () => {
    const result = card(
      renderCard("needs-you", {
        entries: [
          { kind: "merge", id: ID_A, pullRequest: renamePr },
          { kind: "your-step", id: ID_B },
        ],
      }),
    );
    expect(result.blocks[0]).toEqual({ type: "header", text: text("Venter på dig") });
    expect(result.text).toBe("Venter på dig: 2");
  });

  test("a merge entry shows the pull request and offers Merge <n>, Åbn PR and Vent", () => {
    const { blocks } = card(
      renderCard("needs-you", { entries: [{ kind: "merge", id: ID_A, pullRequest: renamePr }] }),
    );
    expect(blocks.slice(1)).toEqual([
      {
        type: "section",
        block_id: "entry-1",
        text: text("Klar til merge\n#4711 Rename the catalog label"),
      },
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.merge",
            text: text("Merge 4711"),
            value: ID_A,
            style: "primary",
          },
          {
            type: "button",
            action_id: "sam.open",
            text: text("Åbn PR"),
            value: ID_A,
            url: PR_4711_URL,
          },
          { type: "button", action_id: "sam.wait", text: text("Vent"), value: ID_A },
        ],
      },
    ]);
  });

  test("a your-step entry without a pull request shows fixed text and offers Gjort", () => {
    const { blocks } = card(
      renderCard("needs-you", { entries: [{ kind: "your-step", id: ID_B }] }),
    );
    expect(blocks.slice(1)).toEqual([
      { type: "section", block_id: "entry-1", text: text("Dit skridt\nIngen pull request endnu") },
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.done",
            text: text("Gjort"),
            value: ID_B,
            style: "primary",
          },
        ],
      },
    ]);
  });

  test("a decision with up to three options offers each, the recommended first, then Svar selv", () => {
    const { blocks } = card(
      renderCard("needs-you", {
        entries: [
          {
            kind: "decision",
            id: ID_C,
            options: ["Behold navnet", "Omdøb", "Udskyd"],
            threadUrl: THREAD_URL,
            pullRequest: fixPr,
          },
        ],
      }),
    );
    expect(blocks.slice(1)).toEqual([
      { type: "section", block_id: "entry-1", text: text("Beslutning\n#4802 Fix the scan retry") },
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.choose.1",
            text: text("Behold navnet"),
            value: ID_C,
            style: "primary",
          },
          { type: "button", action_id: "sam.choose.2", text: text("Omdøb"), value: ID_C },
          { type: "button", action_id: "sam.choose.3", text: text("Udskyd"), value: ID_C },
          {
            type: "button",
            action_id: "sam.answer-self",
            text: text("Svar selv"),
            value: ID_C,
            url: THREAD_URL,
          },
        ],
      },
    ]);
  });

  test("a decision with more than three options offers only Svar selv, a link to the thread", () => {
    const { blocks } = card(
      renderCard("needs-you", {
        entries: [
          { kind: "decision", id: ID_C, options: ["a", "b", "c", "d"], threadUrl: THREAD_URL },
        ],
      }),
    );
    expect(actionsBlocks(blocks)).toEqual([
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.answer-self",
            text: text("Svar selv"),
            value: ID_C,
            url: THREAD_URL,
          },
        ],
      },
    ]);
  });

  test("a pull request outside a run gets only an Åbn PR link, never a merge button", () => {
    const { blocks } = card(
      renderCard("needs-you", { entries: [{ kind: "outside-run", pullRequest: renamePr }] }),
    );
    expect(blocks.slice(1)).toEqual([
      {
        type: "section",
        block_id: "entry-1",
        text: text("Pull request uden kørsel\n#4711 Rename the catalog label"),
      },
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          { type: "button", action_id: "sam.open", text: text("Åbn PR"), url: PR_4711_URL },
        ],
      },
    ]);
  });

  test("each entry gets its own section and actions block, numbered by position", () => {
    const { blocks } = card(
      renderCard("needs-you", {
        entries: [
          { kind: "merge", id: ID_A, pullRequest: renamePr },
          { kind: "merge", id: ID_B, pullRequest: fixPr },
        ],
      }),
    );
    expect(blocks.map((block) => ("block_id" in block ? block.block_id : block.type))).toEqual([
      "header",
      "entry-1",
      "entry-1-actions",
      "entry-2",
      "entry-2-actions",
    ]);
  });
});

describe("running", () => {
  test("lists each run under Kører with a Stop button", () => {
    const result = card(
      renderCard("running", { entries: [{ id: ID_A, pullRequest: renamePr }, { id: ID_B }] }),
    );
    expect(result.text).toBe("Kører: 2");
    expect(result.blocks).toEqual([
      { type: "header", text: text("Kører") },
      { type: "section", block_id: "entry-1", text: text("#4711 Rename the catalog label") },
      {
        type: "actions",
        block_id: "entry-1-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.stop",
            text: text("Stop"),
            value: ID_A,
            style: "danger",
          },
        ],
      },
      { type: "section", block_id: "entry-2", text: text("Ingen pull request endnu") },
      {
        type: "actions",
        block_id: "entry-2-actions",
        elements: [
          {
            type: "button",
            action_id: "sam.stop",
            text: text("Stop"),
            value: ID_B,
            style: "danger",
          },
        ],
      },
    ]);
  });
});

describe("done-since-last", () => {
  test("lists each pull request under Færdigt siden sidst with no buttons", () => {
    const result = card(
      renderCard("done-since-last", {
        entries: [{ pullRequest: renamePr }, { pullRequest: fixPr }],
      }),
    );
    expect(result.text).toBe("Færdigt siden sidst: 2");
    expect(result.blocks).toEqual([
      { type: "header", text: text("Færdigt siden sidst") },
      { type: "section", block_id: "entry-1", text: text("#4711 Rename the catalog label") },
      { type: "section", block_id: "entry-2", text: text("#4802 Fix the scan retry") },
    ]);
  });
});

describe("nothing to show means no card", () => {
  test.each(["needs-you", "running", "done-since-last"] as const)(
    "%s with no entries renders null",
    (type) => {
      expect(renderCard(type, { entries: [] })).toBeNull();
    },
  );
});

describe("problem", () => {
  test("a stuck run offers Prøv igen, Stop and Åbn tråd", () => {
    const result = renderCard("problem", {
      problem: "stuck",
      id: ID_A,
      threadUrl: THREAD_URL,
      pullRequest: renamePr,
    });
    expect(result).toEqual({
      text: "Problem: En kørsel sidder fast.",
      blocks: [
        { type: "header", text: text("Problem") },
        {
          type: "section",
          block_id: "problem",
          text: text("En kørsel sidder fast.\n#4711 Rename the catalog label"),
        },
        {
          type: "actions",
          block_id: "problem-actions",
          elements: [
            {
              type: "button",
              action_id: "sam.retry",
              text: text("Prøv igen"),
              value: ID_A,
              style: "primary",
            },
            {
              type: "button",
              action_id: "sam.stop",
              text: text("Stop"),
              value: ID_A,
              style: "danger",
            },
            {
              type: "button",
              action_id: "sam.open-thread",
              text: text("Åbn tråd"),
              value: ID_A,
              url: THREAD_URL,
            },
          ],
        },
      ],
    });
  });

  test("the Mac that does not answer is a notice with no buttons", () => {
    const message = "Macen svarer ikke.";
    expect(renderCard("problem", { problem: "mac-not-answering" })).toEqual({
      text: `Problem: ${message}`,
      blocks: [
        { type: "header", text: text("Problem") },
        { type: "section", block_id: "problem", text: text(message) },
      ],
    });
  });

  test("a generic problem is a notice with no buttons", () => {
    expect(renderCard("problem", { problem: "notice" })).toEqual({
      text: "Problem: Noget gik galt.",
      blocks: [
        { type: "header", text: text("Problem") },
        { type: "section", block_id: "problem", text: text("Noget gik galt.") },
      ],
    });
  });
});

describe("a decision option with no visible text", () => {
  test("is labelled by its position, as Slack refuses an empty button", () => {
    const { blocks } = card(
      renderCard("needs-you", {
        entries: [
          { kind: "decision", id: ID_C, options: ["Omdøb", "  \t "], threadUrl: THREAD_URL },
        ],
      }),
    );
    expect(actionsBlocks(blocks)[0]?.elements.map((button) => button.text.text)).toEqual([
      "Omdøb",
      "Valg 2",
      "Svar selv",
    ]);
  });
});

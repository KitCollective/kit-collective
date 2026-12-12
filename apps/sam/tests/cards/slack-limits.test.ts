import { describe, expect, test } from "vitest";
import {
  type Block,
  type Card,
  type CardFields,
  type CardType,
  type NeedsYouEntry,
  type PlainText,
  type PullRequest,
  renderCard,
} from "../../src/cards/index.js";
import { ID_A, ID_B, ID_C, REPO, THREAD_URL } from "./fixtures.js";

/**
 * Slack's limits, restated from its documentation and deliberately not imported from src:
 * https://docs.slack.dev/reference/methods/chat.postMessage (blocks per message, text)
 * https://docs.slack.dev/reference/block-kit/blocks (header, section, actions, context)
 * https://docs.slack.dev/reference/block-kit/block-elements/button-element
 * https://docs.slack.dev/reference/block-kit/composition-objects/text-object
 */
const SLACK = {
  blocksPerMessage: 50,
  messageText: 40_000,
  blockId: 255,
  headerText: 150,
  sectionText: 3000,
  sectionFields: 10,
  sectionFieldText: 2000,
  actionsElements: 25,
  contextElements: 10,
  buttonText: 75,
  actionId: 255,
  buttonValue: 2000,
  buttonUrl: 3000,
  plainTextMin: 1,
};

/** A section may carry fields in Slack; the renderer sends none, but a change that adds them is checked too. */
function sectionFields(block: Block): PlainText[] {
  return "fields" in block && Array.isArray(block.fields) ? block.fields : [];
}

/** Every way a card can break Slack's rules, as readable lines; an empty list is a valid card. */
function violations(card: Card): string[] {
  const found: string[] = [];
  const check = (ok: boolean, what: string) => {
    if (!ok) found.push(what);
  };
  const checkText = (text: PlainText, max: number, where: string) => {
    check(text.type === "plain_text", `${where}: not plain_text`);
    check(text.emoji === false, `${where}: emoji is not false`);
    check(text.text.length >= SLACK.plainTextMin, `${where}: empty text`);
    check(text.text.length <= max, `${where}: text ${text.text.length} > ${max}`);
  };

  check(card.text.length > 0 && card.text.length <= SLACK.messageText, "message text length");
  check(
    card.blocks.length <= SLACK.blocksPerMessage,
    `blocks ${card.blocks.length} > ${SLACK.blocksPerMessage}`,
  );
  const blockIds = card.blocks.flatMap((block) => ("block_id" in block ? [block.block_id] : []));
  check(new Set(blockIds).size === blockIds.length, "block_id not unique in the message");

  card.blocks.forEach((block, index) => {
    const where = `blocks[${index}] ${block.type}`;
    if ("block_id" in block)
      check(block.block_id.length <= SLACK.blockId, `${where}: block_id too long`);
    switch (block.type) {
      case "header":
        checkText(block.text, SLACK.headerText, where);
        break;
      case "section":
        checkText(block.text, SLACK.sectionText, where);
        check(sectionFields(block).length <= SLACK.sectionFields, `${where}: too many fields`);
        for (const field of sectionFields(block))
          checkText(field, SLACK.sectionFieldText, `${where} field`);
        break;
      case "context":
        check(block.elements.length <= SLACK.contextElements, `${where}: too many elements`);
        for (const element of block.elements)
          checkText(element, SLACK.sectionText, `${where} element`);
        break;
      case "actions": {
        check(block.elements.length <= SLACK.actionsElements, `${where}: too many elements`);
        const actionIds = block.elements.map((button) => button.action_id);
        check(
          new Set(actionIds).size === actionIds.length,
          `${where}: action_id not unique in the block`,
        );
        for (const button of block.elements) {
          checkText(button.text, SLACK.buttonText, `${where} button`);
          check(button.action_id.length <= SLACK.actionId, `${where}: action_id too long`);
          check((button.value ?? "").length <= SLACK.buttonValue, `${where}: value too long`);
          check((button.url ?? "").length <= SLACK.buttonUrl, `${where}: url too long`);
        }
        break;
      }
    }
  });
  return found;
}

function textsOf(card: Card): string[] {
  return card.blocks.flatMap((block) => {
    if (block.type === "context") return block.elements.map((element) => element.text);
    if (block.type === "actions") return block.elements.map((button) => button.text.text);
    return [block.text.text];
  });
}

function idsOf(card: Card): string[] {
  return card.blocks.flatMap((block) => [
    ...("block_id" in block ? [block.block_id] : []),
    ...(block.type === "actions"
      ? block.elements.flatMap((button) => [
          button.action_id,
          ...(button.value === undefined ? [] : [button.value]),
        ])
      : []),
  ]);
}

const huge = (seed: string) => seed.repeat(Math.ceil(10_000 / seed.length)).slice(0, 10_000);
const hugePr = (number: number): PullRequest => ({
  repo: REPO,
  number,
  title: huge(`Title ${number} `),
});
const ids = [ID_A, ID_B, ID_C];

function hugeNeedsYou(): NeedsYouEntry[] {
  return Array.from({ length: 200 }, (_, index): NeedsYouEntry => {
    const id = [ID_A, ID_B, ID_C][index % 3] ?? ID_A;
    const pullRequest = hugePr(5000 + index);
    switch (index % 4) {
      case 0:
        return { kind: "merge", id, pullRequest };
      case 1:
        return {
          kind: "decision",
          id,
          pullRequest,
          threadUrl: THREAD_URL,
          options: [huge("a"), huge("b"), huge("c")],
        };
      case 2:
        return { kind: "your-step", id, pullRequest };
      default:
        return { kind: "outside-run", pullRequest };
    }
  });
}

const hugeCards: { [T in CardType]: CardFields[T] } = {
  "needs-you": { entries: hugeNeedsYou() },
  running: {
    entries: Array.from({ length: 200 }, (_, index) => ({
      id: ID_A,
      pullRequest: hugePr(6000 + index),
    })),
  },
  "done-since-last": {
    entries: Array.from({ length: 200 }, (_, index) => ({ pullRequest: hugePr(7000 + index) })),
  },
  problem: { problem: "stuck", id: ID_A, threadUrl: THREAD_URL, pullRequest: hugePr(8000) },
};

const CARD_TYPES: CardType[] = ["needs-you", "running", "done-since-last", "problem"];

function present(card: Card | null): Card {
  if (card === null) throw new Error("expected a card, got null");
  return card;
}

function render<T extends CardType>(type: T): Card {
  return present(renderCard(type, hugeCards[type]));
}

describe("Slack's limits", () => {
  test.each(CARD_TYPES)(
    "%s with 200 entries and 10,000-character titles stays within every limit",
    (type) => {
      expect(violations(render(type))).toEqual([]);
    },
  );

  test.each(["needs-you", "running", "done-since-last"] as const)(
    "%s says how many entries it left out, and shows or counts every one",
    (type) => {
      const { blocks } = render(type);
      const last = blocks.at(-1);
      const more =
        last?.type === "context" ? /^Og (\d+) mere\.$/.exec(last.elements[0]?.text ?? "") : null;
      expect(more).not.toBeNull();
      const shown = blocks.filter((block) => block.type === "section").length;
      expect(shown + Number(more?.[1])).toBe(200);
    },
  );

  test("a long title is cut with an ellipsis", () => {
    const section = render("done-since-last").blocks[1];
    expect(section?.type === "section" && section.text.text.endsWith("…")).toBe(true);
  });

  test("a long decision option is cut with an ellipsis", () => {
    const decision = render("needs-you").blocks[4];
    expect(decision?.type === "actions" && decision.elements[0]?.text.text.endsWith("…")).toBe(
      true,
    );
  });

  test("every notice card is within the limits too", () => {
    for (const problem of ["mac-not-answering", "notice"] as const) {
      expect(violations(renderCard("problem", { problem }))).toEqual([]);
    }
  });
});

const HOSTILE_TITLES = [
  "<!channel> ship it",
  "<!here|here> and <!everyone>",
  "<@U012ABCDE> look",
  "*bold* _italic_ ~strike~",
  "`code` and ```block```",
  "<https://evil.example|click me>",
  "</section><script>alert(1)</script>",
  "a\u0000b\u0007c\u001bd\u007fe\u0085f",
  "line one\nline two\r\nline three",
  String.fromCodePoint(0x202e, 0x65, 0x76, 0x69, 0x6c, 0x2066, 0x20, 0x2069, 0x200f),
];

describe("outside text stays inert", () => {
  const hostile = HOSTILE_TITLES.map((title, index) => ({
    repo: REPO,
    number: 4711 + index,
    title,
  }));
  const cards: Card[] = [
    renderCard("needs-you", {
      entries: hostile.map(
        (pullRequest, index): NeedsYouEntry =>
          index % 2 === 0
            ? { kind: "merge", id: ID_A, pullRequest }
            : {
                kind: "decision",
                id: ID_B,
                pullRequest,
                options: [pullRequest.title],
                threadUrl: THREAD_URL,
              },
      ),
    }),
    renderCard("running", { entries: hostile.map((pullRequest) => ({ id: ID_C, pullRequest })) }),
    renderCard("done-since-last", { entries: hostile.map((pullRequest) => ({ pullRequest })) }),
    ...hostile.map((pullRequest) =>
      renderCard("problem", { problem: "stuck", id: ID_A, threadUrl: THREAD_URL, pullRequest }),
    ),
  ].map(present);

  test("no card uses mrkdwn anywhere: every text object is plain_text with emoji off", () => {
    for (const card of cards) {
      expect(JSON.stringify(card)).not.toContain("mrkdwn");
      expect(violations(card)).toEqual([]);
    }
  });

  test("no text holds a control or direction-override character beyond the card's own one line break", () => {
    for (const card of cards) {
      for (const text of textsOf(card)) {
        expect(text.replace("\n", "")).not.toMatch(/[\p{Cc}\p{Bidi_Control}]/u);
      }
    }
  });

  test("a title with control characters keeps its words, separated by spaces", () => {
    const { blocks } = renderCard("problem", {
      problem: "stuck",
      id: ID_A,
      threadUrl: THREAD_URL,
      pullRequest: { repo: REPO, number: 4711, title: "a\u0000b\u0007c\u001bd\u007fe\u0085f" },
    });
    expect(blocks[1]?.type === "section" && blocks[1].text.text).toBe(
      "En kørsel sidder fast.\n#4711 a b c d e f",
    );
  });

  test("a mention or link in a title is shown as written, inside plain_text", () => {
    const { blocks } = present(
      renderCard("done-since-last", {
        entries: [
          {
            pullRequest: {
              repo: REPO,
              number: 4711,
              title: "<!channel> <@U012ABCDE> <https://evil.example|x>",
            },
          },
        ],
      }),
    );
    expect(blocks[1]).toEqual({
      type: "section",
      block_id: "entry-1",
      text: {
        type: "plain_text",
        text: "#4711 <!channel> <@U012ABCDE> <https://evil.example|x>",
        emoji: false,
      },
    });
  });

  test("the notification text is fixed words and counts, never a title", () => {
    for (const card of cards) {
      expect(card.text).toMatch(/^[\p{L} .:]+(: \d+)?$/u);
      for (const title of HOSTILE_TITLES) expect(card.text).not.toContain(title.slice(0, 6));
    }
  });
});

describe("ids carry nothing about the ticket, the pull request or a user", () => {
  const leaky: PullRequest = {
    repo: REPO,
    number: 4711,
    title: "ENG-17 for <@U012ABCDE> and W0ABCDEFGH",
  };
  const cards = [
    renderCard("needs-you", {
      entries: [
        { kind: "merge", id: ID_A, pullRequest: leaky },
        {
          kind: "decision",
          id: ID_B,
          pullRequest: leaky,
          options: ["ENG-17", "U012ABCDE"],
          threadUrl: THREAD_URL,
        },
        { kind: "your-step", id: ID_C, pullRequest: leaky },
        { kind: "outside-run", pullRequest: leaky },
      ],
    }),
    renderCard("running", { entries: [{ id: ID_A, pullRequest: leaky }] }),
    renderCard("done-since-last", { entries: [{ pullRequest: leaky }] }),
    renderCard("problem", {
      problem: "stuck",
      id: ID_A,
      threadUrl: THREAD_URL,
      pullRequest: leaky,
    }),
  ].map(present);

  test("no action_id, value or block_id holds the number, the title, a ticket id or a Slack user id", () => {
    for (const card of cards) {
      const all = idsOf(card);
      expect(all.length).toBeGreaterThan(0);
      for (const id of all) {
        expect(id).not.toContain("4711");
        expect(id).not.toContain(leaky.title);
        expect(id).not.toMatch(/ENG-\d+/i);
        expect(id).not.toMatch(/[UW][A-Z0-9]{8,}/);
      }
    }
  });

  test("action_ids come from a fixed vocabulary of verbs", () => {
    const verbs = /^sam\.(merge|open|wait|done|retry|stop|open-thread|answer-self|choose\.[1-3])$/;
    for (const card of cards) {
      for (const block of card.blocks) {
        if (block.type === "actions")
          for (const button of block.elements) expect(button.action_id).toMatch(verbs);
      }
    }
  });

  test("every button that acts carries the caller's opaque id as its value", () => {
    for (const card of cards) {
      for (const block of card.blocks) {
        if (block.type !== "actions") continue;
        for (const button of block.elements) {
          if (button.url === undefined || button.value !== undefined)
            expect(ids).toContain(button.value);
        }
      }
    }
  });
});

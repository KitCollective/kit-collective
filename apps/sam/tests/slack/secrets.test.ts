import { afterEach, describe, expect, test } from "vitest";
import { renderCard } from "../../src/cards/index.js";
import type { SlackApi } from "../../src/slack/index.js";
import {
  APP_TOKEN,
  BOT_TOKEN,
  changed,
  EMPTY_STATUS,
  envelope,
  everythingWritten,
  fixedStatus,
  type World,
  world,
} from "./harness.js";

const ID = "q7m2x9k4w8z1r5t3y6p0b2c8";

/** An error that carries both tokens in its message, its stack and its cause. */
function leakyError(): Error {
  const error = new Error(`invalid_auth for ${BOT_TOKEN} and ${APP_TOKEN}`, {
    cause: new Error(`token was ${APP_TOKEN} / ${BOT_TOKEN}`),
  });
  error.stack = `Error: ${BOT_TOKEN}\n    at ${APP_TOKEN}`;
  return error;
}

/** The fake Slack, with one call failing with both tokens in its error. */
function failing(method: keyof SlackApi): (slack: SlackApi) => SlackApi {
  return (slack) => ({
    ...slack,
    [method]: async () => {
      throw leakyError();
    },
  });
}

let w: World;
afterEach(() => w.close());

function expectNoToken(...errors: unknown[]): void {
  const written = everythingWritten(w, ...errors);
  expect(written).not.toContain(BOT_TOKEN);
  expect(written).not.toContain(APP_TOKEN);
}

async function thrownBy(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
}

describe("no token appears in a log line, an error, a card or a reply", () => {
  test("Slack refuses the status answer", async () => {
    w = world({ api: failing("postMessage") });

    await w.deliver(envelope("slash-command-sam"));

    expect(w.lines.some((line) => line.includes("slack envelope failed"))).toBe(true);
    expectNoToken();
  });

  test("Slack refuses the not-active reply", async () => {
    w = world({ api: failing("postEphemeral") });

    await w.deliver(envelope("block-actions-merge"));

    expect(w.lines.some((line) => line.includes("slack envelope failed"))).toBe(true);
    expectNoToken();
  });

  test("the status source fails", async () => {
    w = world({
      status: {
        read: async () => {
          throw leakyError();
        },
      },
    });

    await w.deliver(envelope("slash-command-sam"));

    expect(w.lines.some((line) => line.includes("slack envelope failed"))).toBe(true);
    expectNoToken();
  });

  test("a registered handler fails", async () => {
    w = world();
    w.adapter.registerAction("sam.merge", async () => {
      throw leakyError();
    });

    await w.deliver(envelope("message-merge"));

    expect(w.lines.some((line) => line.includes("slack envelope failed"))).toBe(true);
    expectNoToken();
  });

  test("a pull request title holding a token is posted without it", async () => {
    const title = `Rotate ${BOT_TOKEN} and ${APP_TOKEN}`;
    w = world({
      status: fixedStatus({
        ...EMPTY_STATUS,
        running: [
          { id: ID, pullRequest: { repo: "KitCollective/kit-collective", number: 7, title } },
        ],
      }),
    });

    await w.deliver(envelope("slash-command-sam"));

    expect(w.slack.posted).toHaveLength(1);
    expect(JSON.stringify(w.slack.posted)).toContain("#7 Rotate");
    expectNoToken();
  });

  test("a card posted, updated or threaded with a token in it carries none", async () => {
    w = world();
    const card = renderCard("needs-you", {
      entries: [
        {
          kind: "outside-run",
          pullRequest: { repo: "KitCollective/kit-collective", number: 7, title: BOT_TOKEN },
        },
      ],
    });
    if (card === null) throw new Error("expected a card");

    const ts = await w.adapter.postCard(card);
    await w.adapter.updateCard(ts, card);
    await w.adapter.postInThread(ts, card);

    expect(w.slack.posted).toHaveLength(2);
    expect(w.slack.updated).toHaveLength(1);
    expectNoToken();
  });

  test.each(["postCard", "updateCard", "postInThread"] as const)(
    "Slack refuses %s: the error Sam throws and logs carries no token",
    async (method) => {
      const api = method === "updateCard" ? "updateMessage" : "postMessage";
      w = world({ api: failing(api) });
      const card = renderCard("problem", { problem: "notice" });

      const error = await thrownBy(() =>
        method === "postCard"
          ? w.adapter.postCard(card)
          : w.adapter[method]("1765443600.000001", card),
      );

      expect(error).toBeInstanceOf(Error);
      expect(w.lines.length).toBeGreaterThan(0);
      expectNoToken(error);
    },
  );

  test("an envelope that carries a token in its text is not echoed with it", async () => {
    w = world();
    w.adapter.registerAction("sam.merge", async () => {
      throw new Error("refused");
    });

    await w.deliver(changed("message-merge", ["event", "text"], `merge ${BOT_TOKEN}`));

    expectNoToken();
  });
});

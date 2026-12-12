import { afterEach, describe, expect, test } from "vitest";
import type { ApprovalEvent } from "../../src/approval/index.js";
import { changed, type Envelope, envelope, textAt, type World, world } from "./harness.js";

const OTHER_CHANNEL = "C0OTHERCHAN1";
const OTHER_USER = "U0SOMEONE001";
const OTHER_TEAM = "T0ELSEWHERE1";
const OTHER_APP = "A0OTHERAPP01";

let w: World;
let handled: ApprovalEvent[];

function samWithMergeHandler(): World {
  w = world();
  handled = [];
  w.adapter.registerAction("sam.merge", async (event) => {
    handled.push(event);
  });
  return w;
}

afterEach(() => w.close());

/** The id the envelope is recorded under in processed_event (README, Slack). */
function storedId(recorded: Envelope): string {
  const payload = recorded.payload;
  const type = textAt(payload, "type");
  if (type === "event_callback") return `slack-event:${textAt(payload, "event_id")}`;
  if (type === "block_actions") return `slack-interaction:${textAt(payload, "trigger_id")}`;
  return `slack-command:${textAt(payload, "trigger_id")}`;
}

async function expectIgnoredAndStored(recorded: Envelope): Promise<void> {
  await w.deliver(recorded);

  expect(w.slack.posted).toEqual([]);
  expect(w.slack.updated).toEqual([]);
  expect(w.slack.ephemeral).toEqual([]);
  expect(handled).toEqual([]);
  expect(w.store.firstSeen(storedId(recorded))).toMatchObject({ source: "slack" });
}

type Case = [name: string, path: string[], value: string];

const commandFrom: Case[] = [
  ["another channel", ["channel_id"], OTHER_CHANNEL],
  ["another user", ["user_id"], OTHER_USER],
  ["another workspace", ["team_id"], OTHER_TEAM],
  ["another app", ["api_app_id"], OTHER_APP],
];

const mentionFrom: Case[] = [
  ["another channel", ["event", "channel"], OTHER_CHANNEL],
  ["another user", ["event", "user"], OTHER_USER],
  ["a bot", ["event", "bot_id"], "B0OTHERBOT01"],
  ["an app, under the approver's own user id", ["event", "app_id"], OTHER_APP],
];

const messageFrom: Case[] = [
  ["another channel", ["event", "channel"], OTHER_CHANNEL],
  ["another user", ["event", "user"], OTHER_USER],
  ["another workspace", ["team_id"], OTHER_TEAM],
];

const clickFrom: Case[] = [
  ["another channel", ["channel", "id"], OTHER_CHANNEL],
  ["another user", ["user", "id"], OTHER_USER],
  ["another workspace", ["team", "id"], OTHER_TEAM],
  ["another app", ["api_app_id"], OTHER_APP],
];

describe("only the configured channel and approver count; the rest is ignored and stored", () => {
  test("the recorded /sam from the approver in the channel is answered", async () => {
    samWithMergeHandler();

    await w.deliver(envelope("slash-command-sam"));

    expect(w.slack.posted).toHaveLength(1);
  });

  test.each(commandFrom)("a /sam from %s", async (_case, path, value) => {
    samWithMergeHandler();
    await expectIgnoredAndStored(changed("slash-command-sam", path, value));
  });

  test.each(mentionFrom)("a status mention from %s", async (_case, path, value) => {
    samWithMergeHandler();
    await expectIgnoredAndStored(changed("app-mention-status", path, value));
  });

  test.each(messageFrom)("a merge text from %s", async (_case, path, value) => {
    samWithMergeHandler();
    await expectIgnoredAndStored(changed("message-merge", path, value));
  });

  test("a message a bot wrote", async () => {
    samWithMergeHandler();
    await expectIgnoredAndStored(envelope("bot-message"));
  });

  test.each(clickFrom)("a merge click from %s", async (_case, path, value) => {
    samWithMergeHandler();
    await expectIgnoredAndStored(changed("block-actions-merge", path, value));
  });

  test("a click with no handler from another user gets no reply either", async () => {
    w = world();
    handled = [];
    await expectIgnoredAndStored(changed("block-actions-merge", ["user", "id"], OTHER_USER));
  });
});

describe("every envelope is stored before it is acknowledged", () => {
  test.each([
    "slash-command-sam",
    "app-mention-status",
    "message-merge",
    "message-changed",
    "message-deleted",
    "message-from-app",
    "bot-message",
    "block-actions-merge",
    "block-actions-open-pr",
  ])("%s", async (name) => {
    w = world();
    handled = [];

    await w.deliver(envelope(name));

    expect(w.acks).toEqual([{ storedBefore: true }]);
  });

  test("an envelope of a kind Sam does not read is acknowledged, logged and does nothing", async () => {
    w = world();
    handled = [];

    await w.adapter.handle({ type: "view_submission", view: { id: "V0FAKE00001" } }, async () => {
      w.acks.push({ storedBefore: false });
    });

    expect(w.acks).toHaveLength(1);
    expect(w.slack.posted).toEqual([]);
    expect(w.lines.join("\n")).toContain("slack envelope without an id ignored");
  });

  test("an envelope the store cannot record is not acknowledged, so Slack sends it again", async () => {
    w = world({ storeFails: true });
    handled = [];

    await w.deliver(envelope("slash-command-sam"));

    expect(w.acks).toEqual([]);
    expect(w.slack.posted).toEqual([]);
    expect(w.lines.join("\n")).toContain("slack envelope not stored");
  });
});

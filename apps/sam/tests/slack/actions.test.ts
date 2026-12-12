import { afterEach, describe, expect, test } from "vitest";
import {
  type ApprovalDecision,
  type ApprovalEvent,
  createApprovalVerifier,
  type PendingPullRequest,
} from "../../src/approval/index.js";
import { fakeGitHub, fakeT3 } from "../support/index.js";
import { changed, envelope, SETTINGS, type World, world } from "./harness.js";

const OPAQUE = "q7m2x9k4w8z1r5t3y6p0b2c8";
const HEAD = "a".repeat(40);
const PENDING: PendingPullRequest = {
  repo: "KitCollective/kit-collective",
  number: 5,
  headSha: HEAD,
  facts: { changedPaths: ["apps/api/src/catalog/catalog.service.ts"], ticketRisk: "high" },
};
const ORIGIN = {
  userId: SETTINGS.approverUserId,
  appId: SETTINGS.slackAppId,
  teamId: SETTINGS.slackTeamId,
  channelId: SETTINGS.slackChannelId,
};

let w: World;
afterEach(() => w.close());

describe("a click on an acting button with no handler changes nothing and is answered as not active", () => {
  test.each(["sam.merge", "sam.stop", "sam.retry", "sam.start"])("%s", async (actionId) => {
    w = world();
    const t3 = fakeT3([{ name: "harness", capacity: 1 }]);
    const github = fakeGitHub();
    const verifier = createApprovalVerifier({
      settings: SETTINGS,
      agentUserIds: [],
      store: w.store,
      clock: w.clock,
      newId: () => OPAQUE,
    });
    verifier.issueApprovalId({ repo: PENDING.repo, number: 5, headSha: HEAD });

    await w.deliver(changed("block-actions-merge", ["actions", "0", "action_id"], actionId));

    expect(w.slack.ephemeral).toEqual([
      {
        channel: SETTINGS.slackChannelId,
        user: SETTINGS.approverUserId,
        text: "Knappen er ikke aktiv endnu.",
      },
    ]);
    expect(w.slack.posted).toEqual([]);
    expect(w.slack.updated).toEqual([]);
    expect(t3.sessions()).toEqual([]);
    expect(github.takeEvents()).toEqual([]);
    expect(w.store.findApprovalId(OPAQUE)?.usedAt).toBeUndefined();
  });

  test("a link button (Åbn PR) is acknowledged and gets no reply: Slack opens the link", async () => {
    w = world();

    await w.deliver(envelope("block-actions-open-pr"));

    expect(w.acks).toHaveLength(1);
    expect(w.slack.ephemeral).toEqual([]);
    expect(w.slack.posted).toEqual([]);
  });
});

describe("one handler per button kind", () => {
  test("a handler registered for stop gets the stop click and no not-active reply is sent", async () => {
    w = world();
    const stops: ApprovalEvent[] = [];
    w.adapter.registerAction("sam.stop", async (event) => {
      stops.push(event);
    });

    await w.deliver(changed("block-actions-merge", ["actions", "0", "action_id"], "sam.stop"));

    expect(stops).toEqual([{ kind: "click", ...ORIGIN, actionId: "sam.stop", value: OPAQUE }]);
    expect(w.slack.ephemeral).toEqual([]);
  });

  test("a text that is not a merge command reaches no handler", async () => {
    w = world();
    const seen: ApprovalEvent[] = [];
    w.adapter.registerAction("sam.merge", async (event) => {
      seen.push(event);
    });

    await w.deliver(changed("message-merge", ["event", "text"], "looks good to me"));

    expect(seen).toEqual([]);
  });
});

describe("a registered handler receives exactly the approval fields, and verifyApproval judges them", () => {
  function samWithVerifier(): { received: ApprovalEvent[]; decisions: ApprovalDecision[] } {
    w = world();
    const verifier = createApprovalVerifier({
      settings: SETTINGS,
      agentUserIds: [],
      store: w.store,
      clock: w.clock,
      newId: () => OPAQUE,
    });
    verifier.issueApprovalId({ repo: PENDING.repo, number: 5, headSha: HEAD });
    const received: ApprovalEvent[] = [];
    const decisions: ApprovalDecision[] = [];
    w.adapter.registerAction("sam.merge", async (event) => {
      received.push(event);
      decisions.push(verifier.verifyApproval(event, [PENDING]));
    });
    return { received, decisions };
  }

  const approved = {
    approved: true,
    pullRequest: { repo: PENDING.repo, number: 5, headSha: HEAD },
  };

  test("a click on the merge button", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(envelope("block-actions-merge"));

    expect(received).toEqual([{ kind: "click", ...ORIGIN, actionId: "sam.merge", value: OPAQUE }]);
    expect(decisions).toEqual([{ ...approved, via: "click" }]);
    expect(w.slack.ephemeral).toEqual([]);
  });

  test("a typed merge <n>", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(envelope("message-merge"));

    expect(received).toEqual([
      {
        kind: "message",
        ...ORIGIN,
        ts: "1765530060.000200",
        text: "merge 5",
        edited: false,
        fromBot: false,
      },
    ]);
    expect(decisions).toEqual([{ ...approved, via: "message" }]);
  });

  test("an edited message", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(envelope("message-changed"));

    expect(received).toEqual([
      {
        kind: "message",
        ...ORIGIN,
        ts: "1765530060.000200",
        text: "merge 5",
        edited: true,
        fromBot: false,
      },
    ]);
    expect(decisions).toMatchObject([{ approved: false, reason: "edited-message" }]);
  });

  test("a removed message", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(envelope("message-deleted"));

    expect(received).toEqual([
      {
        kind: "message",
        ...ORIGIN,
        ts: "1765530060.000200",
        text: "merge 5",
        edited: true,
        fromBot: false,
      },
    ]);
    expect(decisions).toMatchObject([{ approved: false, reason: "edited-message" }]);
  });

  test("a message sent through an app under the approver's user id", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(envelope("message-from-app"));

    expect(received).toEqual([
      {
        kind: "message",
        ...ORIGIN,
        ts: "1765530180.000500",
        text: "merge 5",
        edited: false,
        fromBot: true,
      },
    ]);
    expect(decisions).toMatchObject([{ approved: false, reason: "agent-sender" }]);
  });

  test("a message that only an app id marks, with no bot id, is from an app too", async () => {
    const { received, decisions } = samWithVerifier();

    await w.deliver(changed("message-from-app", ["event", "bot_id"], ""));

    expect(received).toMatchObject([{ kind: "message", fromBot: true }]);
    expect(decisions).toMatchObject([{ approved: false, reason: "agent-sender" }]);
  });
});

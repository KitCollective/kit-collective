import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  APPROVAL_ID_MAX_AGE_MS,
  ApprovalSetupError,
  type ApprovalVerifier,
  type ClickEvent,
  createApprovalVerifier,
  MERGE_ACTION_ID,
  type MessageEvent,
  OPAQUE_ID,
  type PendingPullRequest,
  type RefusalReason,
} from "../../src/approval/index.js";
import { renderCard } from "../../src/cards/index.js";
import { openStore, type Store } from "../../src/store.js";
import { type FakeClock, fakeClock } from "../support/clock.js";

const APPROVER = "U0APPROVER1";
const AGENT = "U0SAMAGENT1";
const SETTINGS = {
  approverUserId: APPROVER,
  slackAppId: "A0SAMAPP001",
  slackTeamId: "T0WORKSPACE",
  slackChannelId: "C0MAXCODE01",
};
const REPO = "KitCollective/kit-collective";
const HEAD = "a".repeat(40);
const NEW_HEAD = "b".repeat(40);
const START = new Date("2026-12-12T09:00:00Z");

/** A pull request that needs Nicklas: a high Risk is attention by the Risk rule. */
const attention = { changedPaths: ["apps/api/src/catalog/catalog.service.ts"], ticketRisk: "high" };
/** A pull request that matches no trigger. */
const noAttention = {
  changedPaths: ["apps/api/src/catalog/catalog.service.ts"],
  ticketRisk: "low",
};

function pending(overrides: Partial<PendingPullRequest> = {}): PendingPullRequest {
  return { repo: REPO, number: 5, headSha: HEAD, facts: attention, ...overrides };
}

function message(overrides: Partial<MessageEvent> = {}): MessageEvent {
  return {
    kind: "message",
    userId: APPROVER,
    appId: SETTINGS.slackAppId,
    teamId: SETTINGS.slackTeamId,
    channelId: SETTINGS.slackChannelId,
    ts: "1765530000.000100",
    text: "merge 5",
    edited: false,
    fromBot: false,
    ...overrides,
  };
}

function click(value: string, overrides: Partial<ClickEvent> = {}): ClickEvent {
  return {
    kind: "click",
    userId: APPROVER,
    appId: SETTINGS.slackAppId,
    teamId: SETTINGS.slackTeamId,
    channelId: SETTINGS.slackChannelId,
    actionId: MERGE_ACTION_ID,
    value,
    ...overrides,
  };
}

let dir: string;
let clock: FakeClock;
const opened: Store[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sam-approval-"));
  clock = fakeClock(START);
});

afterEach(() => {
  for (const store of opened.splice(0)) store.close();
  rmSync(dir, { recursive: true, force: true });
});

function openAt(path: string): Store {
  const store = openStore(path, clock);
  opened.push(store);
  return store;
}

function close(store: Store): void {
  store.close();
  opened.splice(opened.indexOf(store), 1);
}

function verifierOn(store: Store, agentUserIds: readonly string[] = [AGENT]): ApprovalVerifier {
  return createApprovalVerifier({ settings: SETTINGS, agentUserIds, store, clock });
}

function newVerifier(): ApprovalVerifier {
  return verifierOn(openAt(":memory:"));
}

function issue(verifier: ApprovalVerifier, overrides: { number?: number; headSha?: string } = {}) {
  return verifier.issueApprovalId({ repo: REPO, number: 5, headSha: HEAD, ...overrides });
}

function refusedWith(decision: ReturnType<ApprovalVerifier["verifyApproval"]>): RefusalReason {
  if (decision.approved) throw new Error("expected a refusal, got an approval");
  return decision.reason;
}

describe("a message approves only as exactly `merge <number>` from the approver", () => {
  test("the approver's own `merge 5` approves pull request 5 at its current head", () => {
    expect(newVerifier().verifyApproval(message(), [pending()])).toEqual({
      approved: true,
      via: "message",
      pullRequest: { repo: REPO, number: 5, headSha: HEAD },
    });
  });

  test("picks the pending pull request that has the number", () => {
    const decision = newVerifier().verifyApproval(message({ text: "merge 6" }), [
      pending({ number: 5 }),
      pending({ number: 6, headSha: NEW_HEAD }),
    ]);

    expect(decision).toEqual({
      approved: true,
      via: "message",
      pullRequest: { repo: REPO, number: 6, headSha: NEW_HEAD },
    });
  });

  test("another user is refused", () => {
    const decision = newVerifier().verifyApproval(message({ userId: "U0SOMEONE01" }), [pending()]);

    expect(refusedWith(decision)).toBe("wrong-sender");
  });

  test("another channel is refused", () => {
    const decision = newVerifier().verifyApproval(message({ channelId: "C0OTHERCHAN" }), [
      pending(),
    ]);

    expect(refusedWith(decision)).toBe("wrong-channel");
  });

  test("another workspace is refused", () => {
    const decision = newVerifier().verifyApproval(message({ teamId: "T0ELSEWHERE" }), [pending()]);

    expect(refusedWith(decision)).toBe("wrong-workspace");
  });

  test("another app is refused", () => {
    const decision = newVerifier().verifyApproval(message({ appId: "A0OTHERAPP1" }), [pending()]);

    expect(refusedWith(decision)).toBe("wrong-app");
  });

  test("an edited message is refused", () => {
    const decision = newVerifier().verifyApproval(message({ edited: true }), [pending()]);

    expect(refusedWith(decision)).toBe("edited-message");
  });

  test("a message from a bot is refused even under the approver's id", () => {
    const decision = newVerifier().verifyApproval(message({ fromBot: true }), [pending()]);

    expect(refusedWith(decision)).toBe("agent-sender");
  });

  test.each([
    ["`merge` without a number", "merge"],
    ["`merge ` with a space and no number", "merge "],
    ["a number alone", "5"],
    ["capital letters", "Merge 5"],
    ["a leading space", " merge 5"],
    ["a trailing space", "merge 5 "],
    ["a trailing newline", "merge 5\n"],
    ["a second line", "merge 5\nmerge 6"],
    ["two spaces", "merge  5"],
    ["a tab", "merge\t5"],
    ["a word after the number", "merge 5 please"],
    ["a hash sign", "merge #5"],
    ["a leading zero", "merge 05"],
    ["a zero", "merge 0"],
    ["a minus sign", "merge -5"],
    ["a decimal", "merge 5.0"],
    ["a number beyond a safe integer", "merge 99999999999999999999"],
    ["full-width digits", "merge ５"],
    ["a zero-width space", "merge​ 5"],
    ["Slack formatting", "*merge 5*"],
    ["an empty text", ""],
  ])("%s is not a merge command", (_case, text) => {
    expect(refusedWith(newVerifier().verifyApproval(message({ text }), [pending()]))).toBe(
      "not-a-merge-command",
    );
  });

  test("a number that is no pending pull request is refused", () => {
    const decision = newVerifier().verifyApproval(message({ text: "merge 6" }), [pending()]);

    expect(refusedWith(decision)).toBe("not-pending");
  });

  test("nothing pending refuses every number", () => {
    expect(refusedWith(newVerifier().verifyApproval(message(), []))).toBe("not-pending");
  });

  test("a number that two repositories hold is refused rather than guessed", () => {
    const decision = newVerifier().verifyApproval(message(), [
      pending(),
      pending({ repo: "KitCollective/kc-vault" }),
    ]);

    expect(refusedWith(decision)).toBe("ambiguous-number");
  });

  test("a pull request that needs no attention is never approved", () => {
    const decision = newVerifier().verifyApproval(message(), [pending({ facts: noAttention })]);

    expect(refusedWith(decision)).toBe("no-attention");
  });

  test("a pull request with no usable facts counts as attention, as the attention rule says", () => {
    const decision = newVerifier().verifyApproval(message(), [
      pending({ facts: { changedPaths: [] } }),
    ]);

    expect(decision.approved).toBe(true);
  });

  test.each([
    ["a head that is not a sha", { headSha: "main" }],
    ["a repo that is not owner/name", { repo: "kit-collective" }],
  ])("a pending pull request with %s is refused", (_case, overrides) => {
    const decision = newVerifier().verifyApproval(message(), [pending(overrides)]);

    expect(refusedWith(decision)).toBe("malformed-pending");
  });
});

describe("a message approves once", () => {
  test("the same message again is refused", () => {
    const verifier = newVerifier();
    expect(verifier.verifyApproval(message(), [pending()]).approved).toBe(true);

    expect(refusedWith(verifier.verifyApproval(message(), [pending()]))).toBe("already-handled");
  });

  test("a new message with the same text approves again", () => {
    const verifier = newVerifier();
    verifier.verifyApproval(message(), [pending()]);

    const again = verifier.verifyApproval(message({ ts: "1765530060.000200" }), [pending()]);

    expect(again.approved).toBe(true);
  });

  test("the same message after a restart is refused", () => {
    const path = join(dir, "sam.sqlite");
    const first = openAt(path);
    expect(verifierOn(first).verifyApproval(message(), [pending()]).approved).toBe(true);
    close(first);

    const decision = verifierOn(openAt(path)).verifyApproval(message(), [pending()]);

    expect(refusedWith(decision)).toBe("already-handled");
  });

  test("a command refused for its number cannot be revived by a replay once that number is pending", () => {
    const verifier = newVerifier();
    expect(refusedWith(verifier.verifyApproval(message({ text: "merge 7" }), []))).toBe(
      "not-pending",
    );

    const replay = verifier.verifyApproval(message({ text: "merge 7" }), [pending({ number: 7 })]);

    expect(refusedWith(replay)).toBe("already-handled");
  });

  test("a message that is not the approver's does not use up the message", () => {
    const verifier = newVerifier();
    verifier.verifyApproval(message({ userId: "U0SOMEONE01" }), [pending()]);

    expect(verifier.verifyApproval(message(), [pending()]).approved).toBe(true);
  });
});

describe("a click approves only with an id Sam issued, young, unused and for the same head", () => {
  test("an id issued for the head the pull request still has approves it", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    expect(verifier.verifyApproval(click(id), [pending()])).toEqual({
      approved: true,
      via: "click",
      pullRequest: { repo: REPO, number: 5, headSha: HEAD },
    });
  });

  test("the id names its own pull request, whatever else is pending", () => {
    const verifier = newVerifier();
    const id = issue(verifier, { number: 6, headSha: NEW_HEAD });

    const decision = verifier.verifyApproval(click(id), [
      pending({ number: 5 }),
      pending({ number: 6, headSha: NEW_HEAD }),
    ]);

    expect(decision).toEqual({
      approved: true,
      via: "click",
      pullRequest: { repo: REPO, number: 6, headSha: NEW_HEAD },
    });
  });

  test("issues an opaque id the cards accept as a button value", () => {
    const id = issue(newVerifier());

    expect(id).toMatch(OPAQUE_ID);
    expect(issue(newVerifier())).not.toBe(id);
  });

  test("the merge button of a card carries the action id that is approved", () => {
    const id = issue(newVerifier());

    const card = renderCard("needs-you", {
      entries: [{ kind: "merge", id, pullRequest: { repo: REPO, number: 5, title: "A title" } }],
    });

    const buttons = card?.blocks.flatMap((block) =>
      block.type === "actions" ? block.elements : [],
    );
    expect(buttons).toContainEqual(
      expect.objectContaining({ action_id: MERGE_ACTION_ID, value: id }),
    );
  });

  test("another user clicking is refused", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    const decision = verifier.verifyApproval(click(id, { userId: "U0SOMEONE01" }), [pending()]);

    expect(refusedWith(decision)).toBe("wrong-sender");
  });

  test("a click from another user does not spend the id", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    verifier.verifyApproval(click(id, { userId: "U0SOMEONE01" }), [pending()]);

    expect(verifier.verifyApproval(click(id), [pending()]).approved).toBe(true);
  });

  test.each([
    ["channel", { channelId: "C0OTHERCHAN" }, "wrong-channel"],
    ["workspace", { teamId: "T0ELSEWHERE" }, "wrong-workspace"],
    ["app", { appId: "A0OTHERAPP1" }, "wrong-app"],
  ] as const)("a click in another %s is refused", (_case, overrides, reason) => {
    const verifier = newVerifier();
    const id = issue(verifier);

    expect(refusedWith(verifier.verifyApproval(click(id, overrides), [pending()]))).toBe(reason);
  });

  test("a button that is not the merge button is refused", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    const decision = verifier.verifyApproval(click(id, { actionId: "sam.wait" }), [pending()]);

    expect(refusedWith(decision)).toBe("wrong-action");
  });

  test("an id Sam never issued is refused", () => {
    const decision = newVerifier().verifyApproval(click("q7m2x9k4w8z1r5t3y6p0b2c8"), [pending()]);

    expect(refusedWith(decision)).toBe("unknown-id");
  });

  test.each([
    ["a pull request number", "5"],
    ["a ticket id", "ENG-18"],
    ["a Slack user id", APPROVER],
    ["an id with capitals", "Q7M2X9K4W8Z1R5T3Y6P0B2C8"],
  ])("%s as the button value is refused", (_case, value) => {
    expect(refusedWith(newVerifier().verifyApproval(click(value), [pending()]))).toBe("unknown-id");
  });

  test("an id used before is refused", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    expect(verifier.verifyApproval(click(id), [pending()]).approved).toBe(true);

    expect(refusedWith(verifier.verifyApproval(click(id), [pending()]))).toBe("used-id");
  });

  test("a used id stays used after a restart", () => {
    const path = join(dir, "sam.sqlite");
    const first = openAt(path);
    const firstVerifier = verifierOn(first);
    const id = issue(firstVerifier);
    expect(firstVerifier.verifyApproval(click(id), [pending()]).approved).toBe(true);
    close(first);

    const decision = verifierOn(openAt(path)).verifyApproval(click(id), [pending()]);

    expect(refusedWith(decision)).toBe("used-id");
  });

  test("an id that was never used is still good after a restart", () => {
    const path = join(dir, "sam.sqlite");
    const first = openAt(path);
    const id = issue(verifierOn(first));
    close(first);

    const decision = verifierOn(openAt(path)).verifyApproval(click(id), [pending()]);

    expect(decision.approved).toBe(true);
  });

  test("an id is good one millisecond short of an hour", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    clock.advance(APPROVAL_ID_MAX_AGE_MS - 1);

    expect(verifier.verifyApproval(click(id), [pending()]).approved).toBe(true);
  });

  test("an id of exactly an hour is expired", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    clock.advance(APPROVAL_ID_MAX_AGE_MS);

    expect(refusedWith(verifier.verifyApproval(click(id), [pending()]))).toBe("expired-id");
  });

  test("an expired id is spent: a clock that goes back does not revive it", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    clock.advance(APPROVAL_ID_MAX_AGE_MS + 1);
    verifier.verifyApproval(click(id), [pending()]);
    clock.set(START);

    expect(refusedWith(verifier.verifyApproval(click(id), [pending()]))).toBe("used-id");
  });

  test("an id issued in the future of the clock is refused", () => {
    const verifier = newVerifier();
    clock.set(new Date(START.getTime() + 60_000));
    const id = issue(verifier);
    clock.set(START);

    expect(refusedWith(verifier.verifyApproval(click(id), [pending()]))).toBe("clock-skew");
  });

  test("a changed head sha is refused", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    const decision = verifier.verifyApproval(click(id), [pending({ headSha: NEW_HEAD })]);

    expect(refusedWith(decision)).toBe("head-changed");
  });

  test("an id refused for a changed head cannot be used when the head comes back", () => {
    const verifier = newVerifier();
    const id = issue(verifier);
    verifier.verifyApproval(click(id), [pending({ headSha: NEW_HEAD })]);

    expect(refusedWith(verifier.verifyApproval(click(id), [pending()]))).toBe("used-id");
  });

  test("a fresh id for the new head approves it", () => {
    const verifier = newVerifier();
    issue(verifier);
    const fresh = issue(verifier, { headSha: NEW_HEAD });

    const decision = verifier.verifyApproval(click(fresh), [pending({ headSha: NEW_HEAD })]);

    expect(decision.approved).toBe(true);
  });

  test("a pull request that is no longer pending is refused", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    expect(refusedWith(verifier.verifyApproval(click(id), []))).toBe("not-pending");
  });

  test("a pull request that needs no attention is never approved by a click", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    const decision = verifier.verifyApproval(click(id), [pending({ facts: noAttention })]);

    expect(refusedWith(decision)).toBe("no-attention");
  });

  test("an id for a pull request in another repository does not approve a pending one with the same number", () => {
    const verifier = newVerifier();
    const id = verifier.issueApprovalId({
      repo: "KitCollective/kc-vault",
      number: 5,
      headSha: HEAD,
    });

    const decision = verifier.verifyApproval(click(id), [pending()]);

    expect(refusedWith(decision)).toBe("not-pending");
  });
});

describe("issuing an id", () => {
  test.each([
    ["a head that is not a sha", { repo: REPO, number: 5, headSha: "main" }],
    ["a repo that is not owner/name", { repo: "kit-collective", number: 5, headSha: HEAD }],
    ["number 0", { repo: REPO, number: 0, headSha: HEAD }],
    ["a fractional number", { repo: REPO, number: 5.5, headSha: HEAD }],
  ])("refuses %s", (_case, pullRequest) => {
    expect(() => newVerifier().issueApprovalId(pullRequest)).toThrow(ApprovalSetupError);
  });

  test("refuses an id of a shape the cards would not take", () => {
    const verifier = createApprovalVerifier({
      settings: SETTINGS,
      agentUserIds: [AGENT],
      store: openAt(":memory:"),
      clock,
      newId: () => "ENG-18",
    });

    expect(() => verifier.issueApprovalId({ repo: REPO, number: 5, headSha: HEAD })).toThrow(
      ApprovalSetupError,
    );
  });
});

describe("an event that is not an event", () => {
  test.each([
    ["null", null],
    ["a string", "merge 5"],
    ["an empty object", {}],
    ["an unknown kind", { ...message(), kind: "reaction" }],
    ["a missing sender", { ...message(), userId: undefined }],
    ["a sender that is a number", { ...message(), userId: 42 }],
    ["a text that is not a string", { ...message(), text: ["merge 5"] }],
    ["an edited flag that is not a boolean", { ...message(), edited: "no" }],
    ["a missing bot flag", { ...message(), fromBot: undefined }],
    ["a click without a value", { ...click("x"), value: undefined }],
  ])("%s is refused", (_case, event) => {
    expect(refusedWith(newVerifier().verifyApproval(event, [pending()]))).toBe("malformed-event");
  });
});

describe("the approver is not an agent", () => {
  test("setting up with an approver that is also an agent identity is refused", () => {
    expect(() => verifierOn(openAt(":memory:"), [AGENT, APPROVER])).toThrow(ApprovalSetupError);
  });

  test("a command from an agent identity is refused as an agent's", () => {
    const decision = newVerifier().verifyApproval(message({ userId: AGENT }), [pending()]);

    expect(refusedWith(decision)).toBe("agent-sender");
  });

  test("a click from an agent identity is refused as an agent's", () => {
    const verifier = newVerifier();
    const id = issue(verifier);

    const decision = verifier.verifyApproval(click(id, { userId: AGENT }), [pending()]);

    expect(refusedWith(decision)).toBe("agent-sender");
  });

  test("a refusal never repeats the text or the id it refused", () => {
    const verifier = newVerifier();
    const refused = [
      verifier.verifyApproval(message({ text: "merge 5 SECRET-TEXT" }), [pending()]),
      verifier.verifyApproval(click("secretidsecretidsecretid"), [pending()]),
    ];

    for (const decision of refused) {
      expect(JSON.stringify(decision)).not.toMatch(/SECRET|secretid/i);
    }
  });
});

/**
 * Is this Slack message or click Nicklas's merge approval? (sam-05). Sam may approve only on the
 * approver's own explicit command, never by itself, so every check here fails closed: anything that
 * is not exactly right is refused, with one stated reason. The check makes no Slack or GitHub call
 * and merges nothing; the caller acts on `approved: true`.
 *
 * The only state is the store from sam-01: the opaque ids Sam issued for merge buttons, spent with
 * one conditional update, and the handled message events. Both survive a restart.
 */
import { randomBytes } from "node:crypto";
import { needsAttention, type PullRequestFacts } from "../attention/index.js";
import type { Clock } from "../clock.js";
import type { SamConfig } from "../config.js";
import type { Store } from "../store.js";

/** The only text that approves: `merge`, one space, the pull request number, nothing else. */
export const MERGE_COMMAND = /^merge (\d+)$/;
/** The `action_id` the merge button of a card carries (cards/README.md). */
export const MERGE_ACTION_ID = "sam.merge";
/** An approval id is younger than this, or it is refused. */
export const APPROVAL_ID_MAX_AGE_MS = 60 * 60 * 1000;
/** A random token of lower case letters and digits, the same shape a card accepts as a button value. */
export const OPAQUE_ID = /^[a-z0-9]{20,64}$/;

const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
const HEAD_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const CANONICAL_NUMBER = /^[1-9][0-9]*$/;

export type ApprovalSettings = Pick<
  SamConfig,
  "approverUserId" | "slackAppId" | "slackTeamId" | "slackChannelId"
>;

interface EventContext {
  userId: string;
  appId: string;
  teamId: string;
  channelId: string;
}

/** A Slack message, as the caller has normalised it. */
export interface MessageEvent extends EventContext {
  kind: "message";
  /** The message timestamp: unique per message in a channel. */
  ts: string;
  text: string;
  /** True for an edit, or for a message that has been edited. */
  edited: boolean;
  /** True when a bot or an app wrote it. */
  fromBot: boolean;
}

/** A click on a button, as the caller has normalised it. */
export interface ClickEvent extends EventContext {
  kind: "click";
  actionId: string;
  /** The button's value: the opaque id Sam issued. */
  value: string;
}

export type ApprovalEvent = MessageEvent | ClickEvent;

/** A pull request that waits for the approver. */
export interface PendingPullRequest {
  repo: string;
  number: number;
  /** The head the pull request has now, read by the caller from GitHub. */
  headSha: string;
  /** The facts `needsAttention` judges; a pull request that needs no attention is never approved. */
  facts: PullRequestFacts;
}

export const REFUSAL_REASONS = [
  "malformed-event",
  "agent-sender",
  "wrong-sender",
  "wrong-app",
  "wrong-workspace",
  "wrong-channel",
  "edited-message",
  "not-a-merge-command",
  "already-handled",
  "wrong-action",
  "unknown-id",
  "used-id",
  "expired-id",
  "clock-skew",
  "not-pending",
  "ambiguous-number",
  "malformed-pending",
  "head-changed",
  "no-attention",
] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

export interface Approved {
  approved: true;
  via: "message" | "click";
  /** The pull request and the head the approval is bound to. */
  pullRequest: { repo: string; number: number; headSha: string };
}

export interface Refused {
  approved: false;
  reason: RefusalReason;
  /** One sentence for a log or a reply. Never repeats the text or the id it refused. */
  detail: string;
}

export type ApprovalDecision = Approved | Refused;

export type ApprovalStore = Pick<
  Store,
  "recordEvent" | "issueApprovalId" | "findApprovalId" | "useApprovalId"
>;

export interface ApprovalVerifier {
  /** Issues the opaque id for the merge button of a pull request, bound to its head now. */
  issueApprovalId(pullRequest: { repo: string; number: number; headSha: string }): string;
  /** The decision on one event. `event` is not trusted: anything that is not an event is refused. */
  verifyApproval(event: unknown, pending: readonly PendingPullRequest[]): ApprovalDecision;
}

export class ApprovalSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApprovalSetupError";
  }
}

const refuse = (reason: RefusalReason, detail: string): Refused => ({
  approved: false,
  reason,
  detail,
});

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

const field = (event: unknown, key: string): unknown =>
  typeof event === "object" && event !== null ? Reflect.get(event, key) : undefined;

/** The event as the types say it is, or undefined: Slack's payload is outside input, never trusted. */
function parseEvent(event: unknown): ApprovalEvent | undefined {
  if (typeof event !== "object" || event === null) return undefined;
  const userId = field(event, "userId");
  const appId = field(event, "appId");
  const teamId = field(event, "teamId");
  const channelId = field(event, "channelId");
  if (!isText(userId) || !isText(appId) || !isText(teamId) || !isText(channelId)) return undefined;
  const context = { userId, appId, teamId, channelId };
  const kind = field(event, "kind");
  if (kind === "message") {
    const ts = field(event, "ts");
    const text = field(event, "text");
    const edited = field(event, "edited");
    const fromBot = field(event, "fromBot");
    if (!isText(ts) || typeof text !== "string") return undefined;
    if (typeof edited !== "boolean" || typeof fromBot !== "boolean") return undefined;
    return { ...context, kind, ts, text, edited, fromBot };
  }
  if (kind === "click") {
    const actionId = field(event, "actionId");
    const value = field(event, "value");
    if (!isText(actionId) || !isText(value)) return undefined;
    return { ...context, kind, actionId, value };
  }
  return undefined;
}

/**
 * @param agentUserIds Every identity Sam and its agents act under in Slack. The approver must not be
 *   one of them: an approval is a human's, never an agent's (ticket 44). Wiring the real list waits
 *   for that ticket; until then the caller passes what it knows.
 */
export function createApprovalVerifier(deps: {
  settings: ApprovalSettings;
  agentUserIds: readonly string[];
  store: ApprovalStore;
  clock: Clock;
  /** Makes the opaque id; tests pass a fixed one. */
  newId?: () => string;
}): ApprovalVerifier {
  const { settings, store, clock } = deps;
  const agentUserIds = new Set(deps.agentUserIds);
  if (agentUserIds.has(settings.approverUserId)) {
    throw new ApprovalSetupError(
      "the approver is also one of the agent identities; an approval must come from a person, not from an agent",
    );
  }
  const newId = deps.newId ?? (() => randomBytes(16).toString("hex"));

  /** The pull request an approval names, when it is one of the pending ones, whole and unambiguous. */
  function attentionPullRequest(
    pending: readonly PendingPullRequest[],
    repo: string | undefined,
    number: number,
  ): { pullRequest: PendingPullRequest } | { refused: Refused } {
    const named = pending.filter(
      (candidate) => candidate.number === number && (repo === undefined || candidate.repo === repo),
    );
    if (named.length === 0) {
      return {
        refused: refuse("not-pending", `pull request ${number} is not waiting for approval`),
      };
    }
    if (named.length > 1) {
      return {
        refused: refuse(
          "ambiguous-number",
          `more than one pending pull request is number ${number}`,
        ),
      };
    }
    const [pullRequest] = named;
    if (
      !pullRequest ||
      !REPO.test(pullRequest.repo) ||
      !Number.isSafeInteger(pullRequest.number) ||
      !HEAD_SHA.test(pullRequest.headSha)
    ) {
      return {
        refused: refuse("malformed-pending", `pull request ${number} has no usable repo or head`),
      };
    }
    if (!needsAttention(pullRequest.facts).attention) {
      return {
        refused: refuse(
          "no-attention",
          `pull request ${number} needs no attention, so this path never approves it`,
        ),
      };
    }
    return { pullRequest };
  }

  function verifyMessage(
    event: MessageEvent,
    pending: readonly PendingPullRequest[],
  ): ApprovalDecision {
    if (event.fromBot) return refuse("agent-sender", "a bot or an app wrote the message");
    if (event.edited) return refuse("edited-message", "the message was edited");
    const match = MERGE_COMMAND.exec(event.text);
    const digits = match?.[1];
    if (digits === undefined || !CANONICAL_NUMBER.test(digits)) {
      return refuse("not-a-merge-command", "the text is not exactly `merge <number>`");
    }
    const number = Number(digits);
    if (!Number.isSafeInteger(number)) {
      return refuse("not-a-merge-command", "the number is too large to be a pull request");
    }
    // From here the message is the approver's own command. It counts once, whatever comes of it:
    // a replay of it, from Slack or from the channel history, never approves anything later.
    const first = store.recordEvent({
      id: `slack-message:${event.channelId}:${event.ts}`,
      source: "slack",
    });
    if (!first) return refuse("already-handled", "this message was handled before");
    const found = attentionPullRequest(pending, undefined, number);
    if ("refused" in found) return found.refused;
    const { repo, headSha } = found.pullRequest;
    return { approved: true, via: "message", pullRequest: { repo, number, headSha } };
  }

  function verifyClick(
    event: ClickEvent,
    pending: readonly PendingPullRequest[],
  ): ApprovalDecision {
    if (event.actionId !== MERGE_ACTION_ID) {
      return refuse("wrong-action", "the button is not a merge button");
    }
    const issued = OPAQUE_ID.test(event.value) ? store.findApprovalId(event.value) : undefined;
    if (!issued) return refuse("unknown-id", "Sam issued no such approval id");
    if (issued.usedAt !== undefined) return refuse("used-id", "the approval id was used before");
    // Spent now, before any other check: an id is one chance, whatever the answer.
    if (!store.useApprovalId(issued.id))
      return refuse("used-id", "the approval id was used before");
    const age = clock.now().getTime() - issued.issuedAt.getTime();
    if (age < 0) return refuse("clock-skew", "the approval id was issued in the future");
    if (age >= APPROVAL_ID_MAX_AGE_MS)
      return refuse("expired-id", "the approval id is an hour old or more");
    const found = attentionPullRequest(pending, issued.repo, issued.number);
    if ("refused" in found) return found.refused;
    if (found.pullRequest.headSha !== issued.headSha) {
      return refuse("head-changed", "the pull request has a new head since the button was issued");
    }
    const { repo, number, headSha } = found.pullRequest;
    return { approved: true, via: "click", pullRequest: { repo, number, headSha } };
  }

  return {
    issueApprovalId: ({ repo, number, headSha }) => {
      if (
        !REPO.test(repo) ||
        !Number.isSafeInteger(number) ||
        number < 1 ||
        !HEAD_SHA.test(headSha)
      ) {
        throw new ApprovalSetupError("an approval id needs a GitHub repo, a number and a head sha");
      }
      const id = newId();
      if (!OPAQUE_ID.test(id)) {
        throw new ApprovalSetupError(
          "an approval id must be 20 to 64 lower case letters or digits",
        );
      }
      store.issueApprovalId({ id, repo, number, headSha });
      return id;
    },

    verifyApproval: (rawEvent, pending) => {
      const event = parseEvent(rawEvent);
      if (!event) return refuse("malformed-event", "the event is not a message or a click");
      if (agentUserIds.has(event.userId)) {
        return refuse("agent-sender", "the sender is one of Sam's agent identities");
      }
      if (event.userId !== settings.approverUserId) {
        return refuse("wrong-sender", "the sender is not the approver");
      }
      if (event.appId !== settings.slackAppId) return refuse("wrong-app", "the app is not Sam's");
      if (event.teamId !== settings.slackTeamId) {
        return refuse("wrong-workspace", "the workspace is not Sam's");
      }
      if (event.channelId !== settings.slackChannelId) {
        return refuse("wrong-channel", "the channel is not Sam's");
      }
      return event.kind === "message" ? verifyMessage(event, pending) : verifyClick(event, pending);
    },
  };
}

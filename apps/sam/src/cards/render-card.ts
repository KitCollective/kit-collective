import type { Block, Button, Card, PlainText } from "./blocks.js";
import * as texts from "./texts.js";

export interface PullRequest {
  repo: string;
  number: number;
  title: string;
}

export type NeedsYouEntry =
  | { kind: "merge"; id: string; pullRequest: PullRequest }
  | {
      kind: "decision";
      id: string;
      options: readonly string[];
      threadUrl: string;
      pullRequest?: PullRequest;
    }
  | { kind: "your-step"; id: string; pullRequest?: PullRequest }
  | { kind: "outside-run"; pullRequest: PullRequest };

export interface RunningEntry {
  id: string;
  pullRequest?: PullRequest;
}

export interface DoneEntry {
  pullRequest: PullRequest;
}

export type ProblemFields =
  | { problem: "stuck"; id: string; threadUrl: string; pullRequest?: PullRequest }
  | { problem: "mac-not-answering" }
  | { problem: "notice" };

export interface CardFields {
  "needs-you": { entries: readonly NeedsYouEntry[] };
  running: { entries: readonly RunningEntry[] };
  "done-since-last": { entries: readonly DoneEntry[] };
  problem: ProblemFields;
}

export type CardType = keyof CardFields;

export class CardInputError extends Error {}

const MAX_DECISION_BUTTONS = 3;
/** Ten entries keep a list card at 22 blocks, under Slack's 50, and short enough to read. */
const MAX_ENTRIES = 10;
/** A title past this is cut; Slack allows 3000 in a section, a card line needs far less. */
const MAX_TITLE = 150;
/** Slack's limit for a button's text. */
const MAX_BUTTON_TEXT = 75;
const ELLIPSIS = "…";

/** Control and direction-override characters; a run of them becomes one space. */
const UNSAFE_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu;

/**
 * Makes outside text safe for a plain_text object: no control characters, trimmed, and cut
 * with an ellipsis to `max` UTF-16 units without splitting a character.
 */
function outsideText(raw: string, max: number): string {
  const clean = raw.replace(UNSAFE_CHARACTERS, " ").trim();
  if (clean.length <= max) return clean;
  let cut = "";
  for (const character of clean) {
    if (cut.length + character.length > max - ELLIPSIS.length) break;
    cut += character;
  }
  return `${cut.trimEnd()}${ELLIPSIS}`;
}

function plain(text: string): PlainText {
  return { type: "plain_text", text, emoji: false };
}

function button(actionId: string, label: string, extra: Partial<Button> = {}): Button {
  return { type: "button", action_id: actionId, text: plain(label), ...extra };
}

function pullRequestUrl(pr: PullRequest): string {
  return `https://github.com/${pr.repo}/pull/${pr.number}`;
}

function pullRequestLine(pr: PullRequest | undefined): string {
  if (pr === undefined) return texts.NO_PULL_REQUEST;
  return `#${pr.number} ${outsideText(pr.title, MAX_TITLE)}`.trimEnd();
}

function entryBlocks(position: number, line: string, buttons: Button[]): Block[] {
  const blockId = `entry-${position}`;
  const section: Block = { type: "section", block_id: blockId, text: plain(line) };
  if (buttons.length === 0) return [section];
  return [section, { type: "actions", block_id: `${blockId}-actions`, elements: buttons }];
}

function needsYouEntry(entry: NeedsYouEntry, position: number): Block[] {
  switch (entry.kind) {
    case "merge": {
      const { id, pullRequest } = entry;
      return entryBlocks(position, `${texts.MERGE_LABEL}\n${pullRequestLine(pullRequest)}`, [
        button("sam.merge", texts.mergeButton(pullRequest.number), { value: id, style: "primary" }),
        button("sam.open", texts.OPEN_PULL_REQUEST, {
          value: id,
          url: pullRequestUrl(pullRequest),
        }),
        button("sam.wait", texts.WAIT, { value: id }),
      ]);
    }
    case "decision": {
      const { id, options, threadUrl } = entry;
      const choices =
        options.length > MAX_DECISION_BUTTONS
          ? []
          : options.map((label, index) =>
              button(
                `sam.choose.${index + 1}`,
                outsideText(label, MAX_BUTTON_TEXT) || texts.optionFallback(index + 1),
                index === 0 ? { value: id, style: "primary" } : { value: id },
              ),
            );
      return entryBlocks(
        position,
        `${texts.DECISION_LABEL}\n${pullRequestLine(entry.pullRequest)}`,
        [...choices, button("sam.answer-self", texts.ANSWER_SELF, { value: id, url: threadUrl })],
      );
    }
    case "your-step":
      return entryBlocks(
        position,
        `${texts.YOUR_STEP_LABEL}\n${pullRequestLine(entry.pullRequest)}`,
        [button("sam.done", texts.DONE, { value: entry.id, style: "primary" })],
      );
    case "outside-run":
      return entryBlocks(
        position,
        `${texts.OUTSIDE_RUN_LABEL}\n${pullRequestLine(entry.pullRequest)}`,
        [button("sam.open", texts.OPEN_PULL_REQUEST, { url: pullRequestUrl(entry.pullRequest) })],
      );
  }
}

function listCard<E>(
  heading: string,
  entries: readonly E[],
  render: (entry: E, position: number) => Block[],
): Card | null {
  if (entries.length === 0) return null;
  const blocks: Block[] = [
    { type: "header", text: plain(heading) },
    ...entries.slice(0, MAX_ENTRIES).flatMap((entry, index) => render(entry, index + 1)),
  ];
  const left = entries.length - MAX_ENTRIES;
  if (left > 0)
    blocks.push({ type: "context", block_id: "more", elements: [plain(texts.moreLine(left))] });
  return { text: texts.countLine(heading, entries.length), blocks };
}

function problemCard(fields: ProblemFields): Card {
  const message =
    fields.problem === "stuck"
      ? texts.STUCK
      : fields.problem === "mac-not-answering"
        ? texts.MAC_NOT_ANSWERING
        : texts.NOTICE;
  const blocks: Block[] = [{ type: "header", text: plain(texts.PROBLEM_HEADING) }];
  if (fields.problem === "stuck") {
    const { id, threadUrl } = fields;
    blocks.push(
      {
        type: "section",
        block_id: "problem",
        text: plain(`${message}\n${pullRequestLine(fields.pullRequest)}`),
      },
      {
        type: "actions",
        block_id: "problem-actions",
        elements: [
          button("sam.retry", texts.RETRY, { value: id, style: "primary" }),
          button("sam.stop", texts.STOP, { value: id, style: "danger" }),
          button("sam.open-thread", texts.OPEN_THREAD, { value: id, url: threadUrl }),
        ],
      },
    );
  } else {
    blocks.push({ type: "section", block_id: "problem", text: plain(message) });
  }
  return { text: `${texts.PROBLEM_HEADING}: ${message}`, blocks };
}

const renderers: { [T in CardType]: (fields: CardFields[T]) => Card | null } = {
  "needs-you": ({ entries }) => listCard(texts.NEEDS_YOU_HEADING, entries, needsYouEntry),
  running: ({ entries }) =>
    listCard(texts.RUNNING_HEADING, entries, (entry, position) =>
      entryBlocks(position, pullRequestLine(entry.pullRequest), [
        button("sam.stop", texts.STOP, { value: entry.id, style: "danger" }),
      ]),
    ),
  "done-since-last": ({ entries }) =>
    listCard(texts.DONE_HEADING, entries, (entry, position) =>
      entryBlocks(position, pullRequestLine(entry.pullRequest), []),
    ),
  problem: problemCard,
};

/**
 * Renders one Slack card. Pure: no I/O, clock or environment. A list card with no entries is
 * null (nothing waiting means no card); a problem card always renders.
 */
export function renderCard(type: "problem", fields: ProblemFields): Card;
export function renderCard<T extends CardType>(type: T, fields: CardFields[T]): Card | null;
export function renderCard<T extends CardType>(type: T, fields: CardFields[T]): Card | null {
  return renderers[type](fields);
}

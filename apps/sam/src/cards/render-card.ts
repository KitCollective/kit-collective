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
  return pr === undefined ? texts.NO_PULL_REQUEST : `#${pr.number} ${pr.title}`;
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
                label,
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
    ...entries.flatMap((entry, index) => render(entry, index + 1)),
  ];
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

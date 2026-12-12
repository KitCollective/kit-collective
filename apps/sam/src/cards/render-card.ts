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

/**
 * Thrown for input the renderer will not put in a card. It names the field and the rule,
 * never the value, so the value cannot reach a log or a reply through it.
 */
export class CardInputError extends Error {
  readonly field: string;

  constructor(field: string, rule: string) {
    super(`${field}: ${rule}`);
    this.name = "CardInputError";
    this.field = field;
  }
}

const MAX_DECISION_BUTTONS = 3;
/** Ten entries keep a list card at 22 blocks, under Slack's 50, and short enough to read. */
const MAX_ENTRIES = 10;
/** A title past this is cut; Slack allows 3000 in a section, a card line needs far less. */
const MAX_TITLE = 150;
/** Slack's limit for a button's text. */
const MAX_BUTTON_TEXT = 75;
/** Slack's limit for a button's url. */
const MAX_URL = 3000;
const ELLIPSIS = "…";

/** A random token: lower case letters and digits only, so it cannot spell a ticket id or a Slack id. */
const OPAQUE_ID = /^[a-z0-9]{20,64}$/;
/** A GitHub owner (up to 39, no leading dash) and repository name (up to 100, not . or ..). */
const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;

/** Control and direction-override characters; a run of them becomes one space. */
const UNSAFE_CHARACTERS = /[\p{Cc}\p{Bidi_Control}]+/gu;

function field(path: string, name: string): string {
  return path === "" ? name : `${path}.${name}`;
}

function opaqueId(id: unknown, path: string): string {
  if (typeof id !== "string" || !OPAQUE_ID.test(id)) {
    throw new CardInputError(field(path, "id"), "must be 20 to 64 lower case letters or digits");
  }
  return id;
}

function threadLink(url: unknown, path: string): string {
  if (typeof url !== "string" || url.length > MAX_URL || URL.parse(url)?.protocol !== "https:") {
    throw new CardInputError(
      field(path, "threadUrl"),
      `must be an https link of at most ${MAX_URL} characters`,
    );
  }
  return url;
}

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

interface CheckedPullRequest {
  number: number;
  url: string;
  line: string;
}

function checkedPullRequest(pr: PullRequest, path: string): CheckedPullRequest {
  const at = field(path, "pullRequest");
  if (typeof pr.repo !== "string" || !REPO.test(pr.repo)) {
    throw new CardInputError(field(at, "repo"), "must be a GitHub owner/repo");
  }
  if (typeof pr.number !== "number" || !Number.isSafeInteger(pr.number) || pr.number < 1) {
    throw new CardInputError(field(at, "number"), "must be a whole number from 1");
  }
  if (typeof pr.title !== "string") throw new CardInputError(field(at, "title"), "must be text");
  return {
    number: pr.number,
    url: `https://github.com/${pr.repo}/pull/${pr.number}`,
    line: `#${pr.number} ${outsideText(pr.title, MAX_TITLE)}`.trimEnd(),
  };
}

function pullRequestLine(pr: PullRequest | undefined, path: string): string {
  return pr === undefined ? texts.NO_PULL_REQUEST : checkedPullRequest(pr, path).line;
}

function entryBlocks(position: number, line: string, buttons: Button[]): Block[] {
  const blockId = `entry-${position}`;
  const section: Block = { type: "section", block_id: blockId, text: plain(line) };
  if (buttons.length === 0) return [section];
  return [section, { type: "actions", block_id: `${blockId}-actions`, elements: buttons }];
}

function optionLabel(label: unknown, index: number, path: string): string {
  if (typeof label !== "string") {
    throw new CardInputError(`${path}.options[${index}]`, "must be text");
  }
  return outsideText(label, MAX_BUTTON_TEXT) || texts.optionFallback(index + 1);
}

function needsYouEntry(entry: NeedsYouEntry, position: number, path: string): Block[] {
  switch (entry.kind) {
    case "merge": {
      const id = opaqueId(entry.id, path);
      const pr = checkedPullRequest(entry.pullRequest, path);
      return entryBlocks(position, `${texts.MERGE_LABEL}\n${pr.line}`, [
        button("sam.merge", texts.mergeButton(pr.number), { value: id, style: "primary" }),
        button("sam.open", texts.OPEN_PULL_REQUEST, { value: id, url: pr.url }),
        button("sam.wait", texts.WAIT, { value: id }),
      ]);
    }
    case "decision": {
      const id = opaqueId(entry.id, path);
      const threadUrl = threadLink(entry.threadUrl, path);
      const labels = entry.options.map((label, index) => optionLabel(label, index, path));
      const choices =
        labels.length > MAX_DECISION_BUTTONS
          ? []
          : labels.map((label, index) =>
              button(
                `sam.choose.${index + 1}`,
                label,
                index === 0 ? { value: id, style: "primary" } : { value: id },
              ),
            );
      return entryBlocks(
        position,
        `${texts.DECISION_LABEL}\n${pullRequestLine(entry.pullRequest, path)}`,
        [...choices, button("sam.answer-self", texts.ANSWER_SELF, { value: id, url: threadUrl })],
      );
    }
    case "your-step":
      return entryBlocks(
        position,
        `${texts.YOUR_STEP_LABEL}\n${pullRequestLine(entry.pullRequest, path)}`,
        [button("sam.done", texts.DONE, { value: opaqueId(entry.id, path), style: "primary" })],
      );
    case "outside-run": {
      const pr = checkedPullRequest(entry.pullRequest, path);
      return entryBlocks(position, `${texts.OUTSIDE_RUN_LABEL}\n${pr.line}`, [
        button("sam.open", texts.OPEN_PULL_REQUEST, { url: pr.url }),
      ]);
    }
  }
}

/** Every entry is checked, also those past the cap, so a bad one never hides behind "Og N mere.". */
function listCard<E>(
  heading: string,
  entries: readonly E[],
  render: (entry: E, position: number, path: string) => Block[],
): Card | null {
  if (entries.length === 0) return null;
  const groups = entries.map((entry, index) => render(entry, index + 1, `entries[${index}]`));
  const blocks: Block[] = [
    { type: "header", text: plain(heading) },
    ...groups.slice(0, MAX_ENTRIES).flat(),
  ];
  const left = entries.length - MAX_ENTRIES;
  if (left > 0) {
    blocks.push({ type: "context", block_id: "more", elements: [plain(texts.moreLine(left))] });
  }
  return { text: texts.countLine(heading, entries.length), blocks };
}

function problemCard(fields: ProblemFields): Card {
  const header: Block = { type: "header", text: plain(texts.PROBLEM_HEADING) };
  if (fields.problem !== "stuck") {
    const message = fields.problem === "mac-not-answering" ? texts.MAC_NOT_ANSWERING : texts.NOTICE;
    return {
      text: `${texts.PROBLEM_HEADING}: ${message}`,
      blocks: [header, { type: "section", block_id: "problem", text: plain(message) }],
    };
  }
  const id = opaqueId(fields.id, "");
  const threadUrl = threadLink(fields.threadUrl, "");
  return {
    text: `${texts.PROBLEM_HEADING}: ${texts.STUCK}`,
    blocks: [
      header,
      {
        type: "section",
        block_id: "problem",
        text: plain(`${texts.STUCK}\n${pullRequestLine(fields.pullRequest, "")}`),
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
    ],
  };
}

const renderers: { [T in CardType]: (fields: CardFields[T]) => Card | null } = {
  "needs-you": ({ entries }) => listCard(texts.NEEDS_YOU_HEADING, entries, needsYouEntry),
  running: ({ entries }) =>
    listCard(texts.RUNNING_HEADING, entries, (entry, position, path) =>
      entryBlocks(position, pullRequestLine(entry.pullRequest, path), [
        button("sam.stop", texts.STOP, { value: opaqueId(entry.id, path), style: "danger" }),
      ]),
    ),
  "done-since-last": ({ entries }) =>
    listCard(texts.DONE_HEADING, entries, (entry, position, path) =>
      entryBlocks(position, pullRequestLine(entry.pullRequest, path), []),
    ),
  problem: problemCard,
};

/**
 * Renders one Slack card. Pure: no I/O, clock or environment. A list card with no entries is
 * null (nothing waiting means no card); a problem card always renders. Throws CardInputError
 * for an id, repo, number, title, option or link it will not use; never for size.
 */
export function renderCard(type: "problem", fields: ProblemFields): Card;
export function renderCard<T extends CardType>(type: T, fields: CardFields[T]): Card | null;
export function renderCard<T extends CardType>(type: T, fields: CardFields[T]): Card | null {
  return renderers[type](fields);
}

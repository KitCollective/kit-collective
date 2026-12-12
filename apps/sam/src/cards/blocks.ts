/**
 * The few Slack Block Kit shapes a card uses (https://docs.slack.dev/reference/block-kit).
 * Every text object is plain_text with emoji off: Slack shows it as written and parses no
 * mention, link or formatting in it.
 */
export interface PlainText {
  type: "plain_text";
  text: string;
  emoji: false;
}

export interface Button {
  type: "button";
  action_id: string;
  text: PlainText;
  value?: string;
  url?: string;
  style?: "primary" | "danger";
}

export interface HeaderBlock {
  type: "header";
  text: PlainText;
}

export interface SectionBlock {
  type: "section";
  block_id: string;
  text: PlainText;
}

export interface ActionsBlock {
  type: "actions";
  block_id: string;
  elements: Button[];
}

export interface ContextBlock {
  type: "context";
  block_id: string;
  elements: PlainText[];
}

export type Block = HeaderBlock | SectionBlock | ActionsBlock | ContextBlock;

/** The part of a `chat.postMessage` payload that a card is. */
export interface Card {
  text: string;
  blocks: Block[];
}

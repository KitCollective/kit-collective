/**
 * The status answer: the three groups in one message, each the group's card from renderCard, or
 * its heading alone when nothing is in it. The cards' block ids repeat from card to card, and Slack
 * wants them unique within a message, so each is prefixed with its group.
 */
import {
  type Block,
  type Card,
  type DoneEntry,
  type NeedsYouEntry,
  type RunningEntry,
  renderCard,
} from "../cards/index.js";
import { countLine, DONE_HEADING, NEEDS_YOU_HEADING, RUNNING_HEADING } from "../cards/texts.js";

export interface Status {
  needsYou: readonly NeedsYouEntry[];
  running: readonly RunningEntry[];
  doneSinceLast: readonly DoneEntry[];
}

/** Where the status comes from. A fake fills it until ENG-61 reads it from T3. */
export interface StatusSource {
  read(): Promise<Status>;
}

function group(prefix: string, heading: string, card: Card | null): Card {
  if (card === null) {
    return {
      text: countLine(heading, 0),
      blocks: [{ type: "header", text: { type: "plain_text", text: heading, emoji: false } }],
    };
  }
  return {
    text: card.text,
    blocks: card.blocks.map(
      (block): Block =>
        block.type === "header" ? block : { ...block, block_id: `${prefix}-${block.block_id}` },
    ),
  };
}

export function statusAnswer(status: Status): Card {
  const groups = [
    group("needs-you", NEEDS_YOU_HEADING, renderCard("needs-you", { entries: status.needsYou })),
    group("running", RUNNING_HEADING, renderCard("running", { entries: status.running })),
    group(
      "done-since-last",
      DONE_HEADING,
      renderCard("done-since-last", { entries: status.doneSinceLast }),
    ),
  ];
  return {
    text: groups.map((g) => g.text).join(", "),
    blocks: groups.flatMap((g) => g.blocks),
  };
}

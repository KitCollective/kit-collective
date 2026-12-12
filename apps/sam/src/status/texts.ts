/**
 * The Danish words of the cards this module builds itself. Every one is a PROPOSAL until Nicklas
 * approves it. The Problem card for a silent hub is not here: it is the renderer's
 * `mac-not-answering` card.
 */
import { type Card, renderCard } from "../cards/index.js";
import { YOUR_STEP_LABEL } from "../cards/texts.js";

/** PROPOSAL: the Problem card, edited in place when the hub answers again */
export const MAC_ANSWERS_AGAIN = "Macen svarer igen.";

/** PROPOSAL */
export const tokenEndsIn = (days: number): string =>
  `T3-adgangen slutter om ${days} ${days === 1 ? "dag" : "dage"}. Udsted en ny på Macen og læg den ind, hvor Sam læser den.`;

/** PROPOSAL */
export const TOKEN_ENDED =
  "T3-adgangen er udløbet. Udsted en ny på Macen og læg den ind, hvor Sam læser den.";

function plain(text: string) {
  return { type: "plain_text", text, emoji: false } as const;
}

/** The Problem card once the hub answers again: same heading, so it replaces the first in place. */
export function macAnswersAgainCard(): Card {
  const problem = renderCard("problem", { problem: "mac-not-answering" });
  const header = problem.blocks[0];
  if (header === undefined) throw new Error("the problem card has no header");
  return {
    text: `${header.type === "header" ? header.text.text : ""}: ${MAC_ANSWERS_AGAIN}`,
    blocks: [header, { type: "section", block_id: "problem", text: plain(MAC_ANSWERS_AGAIN) }],
  };
}

/** The "Dit skridt" card for a sign-in that is about to end or has ended. No button: nothing here acts. */
export function tokenExpiryCard(daysLeft: number): Card {
  const text = daysLeft > 0 ? tokenEndsIn(daysLeft) : TOKEN_ENDED;
  return {
    text: `${YOUR_STEP_LABEL}: ${text}`,
    blocks: [
      { type: "header", text: plain(YOUR_STEP_LABEL) },
      { type: "section", block_id: "token-expiry", text: plain(text) },
    ],
  };
}

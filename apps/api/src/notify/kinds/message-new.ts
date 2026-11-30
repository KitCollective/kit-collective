import { appLink } from "../links.js";
import type { MailDefinition } from "../template/types.js";

export type MessageNewMailData = {
  senderHandle: string;
  conversationId: string;
} & ({ content: "text"; text: string } | { content: "image" | "jersey"; text?: undefined });

/**
 * Mail 08, new message (docs/design-system.md → Transactional e-mail): board 1, body Message,
 * button Svar. Subject and headline come from the lock, the supporting line from Paper `Lys / 08`.
 * The preheader, the footer reason after the switch split and the words for a message without
 * text were approved 2026-11-30.
 */
export const messageNewMail: MailDefinition<MessageNewMailData> = {
  board: 1,
  subject: ({ senderHandle }) => `Ny besked fra ${senderHandle}`,
  preheader: ({ senderHandle }) => `Fra ${senderHandle}.`,
  headline: "Ny besked",
  supportingLine: ({ senderHandle }) => `Fra ${senderHandle}.`,
  parts: (data) => [
    {
      part: "message",
      text:
        data.text ??
        `${data.senderHandle} har sendt ${data.content === "image" ? "et billede" : "en trøje"}.`,
    },
  ],
  button: {
    label: "Svar",
    target: ({ conversationId }) => appLink.conversation(conversationId),
  },
  footerReason:
    "Du får denne mail, fordi mail om beskeder er slået til. Slå fra under Notifikationer.",
};

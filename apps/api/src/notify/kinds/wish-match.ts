import { appLink } from "../links.js";
import type { MailDefinition } from "../template/types.js";
import { gap } from "./account-copy.js";

export type WishMatchMailData = {
  club: string;
  /** Type · season, as the lock's Jersey part shows it. */
  meta: string;
  photoUrl?: string;
  ownerHandle: string;
  /** Only when the owner shares their city (Vis by). */
  ownerCity?: string;
  jerseyId: string;
  /** What the wish names, as the footer says it. Absent for a wish without a Club or NationalTeam. */
  wish?: string;
};

/**
 * Mail 09, wish match (docs/design-system.md → Transactional e-mail): board 3, body Jersey, Fact
 * rows Ejer and Status, button Se trøjen. The supporting line and the footer come from Paper
 * `Lys / 09`. The preheader and the footer for a wish without a side are not approved: flagged gaps.
 */
export const wishMatchMail: MailDefinition<WishMatchMailData> = {
  board: 3,
  subject: () => "Din ønskede trøje er dukket op",
  preheader: () => gap("underlinje"),
  headline: "Den er dukket op",
  supportingLine: () => "En trøje fra din ønskeliste.",
  parts: ({ club, meta, photoUrl, ownerHandle, ownerCity }) => [
    { part: "jersey", club, meta, photoUrl },
    {
      part: "factRows",
      rows: [
        { label: "Ejer", value: ownerCity ? `${ownerHandle} · ${ownerCity}` : ownerHandle },
        { label: "Status", value: "Åben for bud" },
      ],
    },
  ],
  button: { label: "Se trøjen", target: ({ jerseyId }) => appLink.jersey(jerseyId) },
  footerReason: ({ wish }) =>
    wish
      ? `Du får denne mail, fordi du har et ønske på ${wish}. Slå fra under Notifikationer.`
      : gap("fodnotens årsag"),
};

import type { CollectionPeerJersey } from "@kit/api-contract";
import { JERSEY_SIZE_LABELS_DA, KIT_TYPE_LABELS_DA } from "@kit/domain";
import { conditionInList } from "@/jersey-detail/condition-copy";

export type SendBidSummary = {
  title: string;
  season: string;
  /** Player (or kit type), size, condition. */
  facts: string;
  /** Who owns it. */
  byline: string;
};

/** Jersey summary of Send bud (docs/design-system.md → Send bid, and Revision 2026-11-28). */
export function buildSendBidSummary(
  jersey: Pick<
    CollectionPeerJersey,
    | "clubLabel"
    | "seasonLabel"
    | "type"
    | "size"
    | "condition"
    | "playerLabel"
    | "playerNumber"
    | "ownerHandle"
  >,
): SendBidSummary {
  const player = jersey.playerLabel
    ? [jersey.playerLabel, jersey.playerNumber].filter(Boolean).join(" ")
    : null;

  return {
    title: jersey.clubLabel,
    season: jersey.seasonLabel,
    facts: [
      player ?? KIT_TYPE_LABELS_DA[jersey.type],
      `str. ${JERSEY_SIZE_LABELS_DA[jersey.size]}`,
      conditionInList(jersey.condition),
    ].join(", "),
    byline: `Fra ${jersey.ownerHandle}`,
  };
}

/** One line above the button: what a send does, or why the last one failed. */
export function sendBidNotice({
  ownerHandle,
  error,
}: {
  ownerHandle: string;
  error: string | null;
}): { text: string; failed: boolean } {
  return error
    ? { text: error, failed: true }
    : { text: `${ownerHandle} får dit bud i Indbakke. Det er ikke et køb.`, failed: false };
}

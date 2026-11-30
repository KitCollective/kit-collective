import type { CollectionPeerJersey } from "@kit/api-contract";
import { JERSEY_SIZE_LABELS_DA, KIT_TYPE_LABELS_DA } from "@kit/domain";
import { CONDITION_OF_TEN, CONDITION_TITLE, conditionSpoken } from "@/jersey-detail/condition-copy";
import { collectorCaption } from "./browse-view-model";
import { peerProfileHref, sideMarkPath } from "./search-view-model";

/**
 * View logic for the foreign UserJersey detail (docs/design-system.md → Foreign UserJersey
 * detail, and Revision 2026-11-28). Pure: no React, no react-native.
 */

export type ForeignFact = {
  key: "size" | "condition" | "badge";
  value: string;
  caption: string;
  /** Set as large print; words are set as a heading. */
  print: boolean;
  /** Only when the caption and value do not read well aloud in that order. */
  accessibilityLabel?: string;
};

export type ForeignOwnerRowView = {
  handle: string;
  /** City per Vis by, then the number of jerseys. */
  caption: string;
  /** Peer Profil of the owner. */
  href: string;
  accessibilityLabel: string;
};

export type ForeignJerseyView = {
  title: string;
  /** The type, then the player on the back. */
  caption: string;
  hasPlayer: boolean;
  season: string;
  crestPath: string;
  /** An unset fact is left out; nothing here is a target. */
  facts: ForeignFact[];
  owner: ForeignOwnerRowView;
};

function factsFor(jersey: CollectionPeerJersey): ForeignFact[] {
  const facts: ForeignFact[] = [];
  const size = JERSEY_SIZE_LABELS_DA[jersey.size];
  if (size) {
    facts.push({ key: "size", value: size, caption: "Størrelse", print: true });
  }
  facts.push({
    key: "condition",
    value: String(jersey.condition),
    caption: CONDITION_OF_TEN,
    print: true,
    accessibilityLabel: `${CONDITION_TITLE}, ${conditionSpoken(jersey.condition)}`,
  });
  if (jersey.patches.length > 0) {
    facts.push({
      key: "badge",
      value: jersey.patches.map((patch) => patch.label).join(", "),
      caption: "Badge",
      print: false,
    });
  }
  return facts;
}

export function buildForeignJerseyView(jersey: CollectionPeerJersey): ForeignJerseyView {
  const player = jersey.playerLabel
    ? [jersey.playerLabel, jersey.playerNumber].filter(Boolean).join(" ")
    : null;
  const ownerCaption = collectorCaption(jersey.ownerCity, jersey.ownerJerseyCount);

  return {
    title: jersey.clubLabel,
    caption: [KIT_TYPE_LABELS_DA[jersey.type], player].filter(Boolean).join(", "),
    hasPlayer: player !== null,
    season: jersey.seasonLabel,
    crestPath: sideMarkPath(jersey),
    facts: factsFor(jersey),
    owner: {
      handle: jersey.ownerHandle,
      caption: ownerCaption,
      href: peerProfileHref(jersey.ownerHandle),
      accessibilityLabel: `Ejer, ${jersey.ownerHandle}, ${ownerCaption}`,
    },
  };
}

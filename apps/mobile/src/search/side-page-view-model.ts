import type {
  CollectionDiscoverCatalogDrill,
  CollectionDiscoverDrillJersey,
} from "@kit/api-contract";
import { JERSEY_SIZE_LABELS_DA, KIT_TYPE_LABELS_DA } from "@kit/domain";
import { copy } from "@/locales";
import { shortSeason } from "@/profile/profile-view-model";

/** The pure view-model of the Club and NationalTeam pages under Søg. */

/** The value of the tab that shows every season. A season's value is its label, never this. */
export const ALL_SEASONS = "all";

export type SideSeason = {
  value: string;
  label: string;
  /** What a wish for this season starts with; absent on Alle. */
  wish?: { seasonId: string; seasonLabel: string };
};

export type SideCard = {
  id: string;
  href: string;
  /** The season the card is filtered by, as its tab's value. */
  seasonValue: string;
  season: string;
  size: string;
  detail: string;
  owner: string;
  openForBid: boolean;
  photo: CollectionDiscoverDrillJersey["photos"][number] | null;
};

export type SidePage = {
  side: { clubId: string } | { nationalTeamId: string };
  title: string;
  countLine: string;
  seasons: SideSeason[];
  /** Open for bids first; inside both groups the order the API gave, newest first. */
  cards: SideCard[];
};

function sideCard(jersey: CollectionDiscoverDrillJersey): SideCard {
  const player = [jersey.card?.playerLabel, jersey.card?.playerNumber].filter(Boolean).join(" ");

  return {
    id: jersey.id,
    href: `/(tabs)/search/${jersey.id}`,
    seasonValue: jersey.seasonLabel,
    season: shortSeason(jersey.seasonLabel),
    size: copy.search.bid.size(JERSEY_SIZE_LABELS_DA[jersey.size]),
    detail: [KIT_TYPE_LABELS_DA[jersey.type], player].filter(Boolean).join(", "),
    owner: [jersey.ownerHandle, jersey.card?.ownerLocation].filter(Boolean).join(", "),
    openForBid: jersey.card?.openForBid ?? false,
    photo: jersey.photos[0] ?? null,
  };
}

/**
 * Seasons are grouped by label: each league has its own season row, and a side that has changed
 * league must not get the same season twice.
 */
function seasonTabs(jerseys: CollectionDiscoverDrillJersey[]): SideSeason[] {
  const idByLabel = new Map<string, string>();
  for (const jersey of jerseys) {
    if (!idByLabel.has(jersey.seasonLabel)) {
      idByLabel.set(jersey.seasonLabel, jersey.seasonId);
    }
  }
  // Labels open with a four-digit year, so their text order is their age.
  const newestFirst = [...idByLabel].sort(([left], [right]) => right.localeCompare(left));

  return [
    { value: ALL_SEASONS, label: copy.search.side.allSeasons },
    ...newestFirst.map(([seasonLabel, seasonId]) => ({
      value: seasonLabel,
      label: shortSeason(seasonLabel),
      wish: { seasonId, seasonLabel },
    })),
  ];
}

export function buildSidePage(drill: CollectionDiscoverCatalogDrill): SidePage {
  const cards = drill.jerseys.map(sideCard);
  const open = cards.filter((card) => card.openForBid);

  return {
    side: drill.kind === "national_team" ? { nationalTeamId: drill.id } : { clubId: drill.id },
    title: drill.title,
    countLine: copy.search.side.countLine(cards.length, open.length),
    seasons: seasonTabs(drill.jerseys),
    cards: [...open, ...cards.filter((card) => !card.openForBid)],
  };
}

export function cardsForSeason(page: SidePage, value: string): SideCard[] {
  return value === ALL_SEASONS
    ? page.cards
    : page.cards.filter((card) => card.seasonValue === value);
}

/** Nyt ønske with the side filled in, and the season when one is chosen. */
export function sideWishHref(page: SidePage, value: string) {
  const season = page.seasons.find((candidate) => candidate.value === value)?.wish;

  return {
    pathname: "/wish" as const,
    params: { ...page.side, sideLabel: page.title, ...season },
  };
}

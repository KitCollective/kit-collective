import type { CollectionFilterType, CollectionShowOnly } from "@/collection/collection-filter";
import type { CollectionSort } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import type { RailGrouping } from "@/collection/rail-view-model";
import type { Copy } from "../index";

const sorts: Record<CollectionSort, string> = {
  newest: "Newest",
  oldestSeason: "Oldest season",
  sideAZ: "Team A–Z",
};

const filterTypes: Record<CollectionFilterType, string> = {
  home: "Home",
  away: "Away",
  third: "Third",
  gk: "Goalkeeper",
};

const showOnly: Record<CollectionShowOnly, string> = {
  openForBids: "Open for bids",
  playerPrint: "With player print",
  signed: "Signed",
  missingData: "Missing data",
};

const decade = (shortYear: string) => `${shortYear}s`;

const layouts: Record<CollectionLayout, string> = {
  grid: "Grid",
  rail: "Rack",
};

const railGroupings: Record<RailGrouping, string> = {
  team: "Team",
  decade: "Decade",
  league: "League",
};

/** The noun of a filtered-empty title: every jersey, or one team's. */
const jerseysOf = (team: string | null) => (team === null ? "jerseys" : `${team} jerseys`);

export const collection: Copy["collection"] = {
  header: {
    title: "Collection",
    add: "Add a jersey",
  },
  empty: {
    title: "The rack is empty",
    add: "Add jersey",
  },
  error: {
    title: "We can't load your collection",
    body: "Your jerseys are still there. Try again in a moment.",
    retry: "Try again",
  },
  offline: {
    label: "Offline",
    hint: "You're seeing the collection as it was last time.",
  },
  loading: "Loading your collection",
  summary: {
    jerseys: (count: number) => `${count} ${count === 1 ? "jersey" : "jerseys"}`,
    sides: (count: number) => `${count} ${count === 1 ? "team" : "teams"}`,
    oldestFrom: (year: number) => `oldest from ${year}`,
    separator: " · ",
  },
  search: {
    placeholder: "Search the collection",
    clear: "Clear search",
  },
  toolRow: {
    sortTitle: "Sort",
    sortPill: (current: string) => `Sort, ${current}`,
    filter: "Filter",
    showAs: (layout: string) => `View as ${layout}`,
  },
  sideChips: {
    accessibilityLabel: (label: string, count: number) =>
      `${label}, ${count} ${count === 1 ? "jersey" : "jerseys"}`,
  },
  sorts,
  filter: {
    title: "Filter",
    reset: "Reset",
    show: (count: number) => `Show ${count} ${count === 1 ? "jersey" : "jerseys"}`,
    groups: {
      decade: "Decade",
      type: "Type",
      showOnly: "Show only",
    },
    decade: (start: number) => decade(String(start % 100).padStart(2, "0")),
    types: filterTypes,
    showOnly,
    remove: (label: string) => `Remove filter ${label}`,
  },
  layouts,
  railGroupings,
  rail: {
    unknownDecade: "Unknown decade",
    decade,
    noLeague: "No league",
  },
  tile: {
    new: "New",
    bids: (count: number) => `${count} ${count === 1 ? "bid" : "bids"}`,
    missingSeason: "Missing season",
    missingSide: "Missing team",
    private: "Private",
  },
  noResult: {
    title: (team: string | null) => `No ${jerseysOf(team)} found`,
    showAll: "Show all jerseys",
  },
  crestFilter: {
    all: "All",
    allPrint: "ALL",
  },
  viewSort: {
    title: "View and sort",
    view: "View",
    sort: "Sort",
  },
  /** Profil's active filter chip (`ActiveViewChip`): it takes the filter off again. */
  clearView: (label: string) => `Remove filter ${label}`,
  favoritesMeta: (count: number) => `${count} ${count === 1 ? "jersey" : "jerseys"}`,
  /** Samling 2.1 C: the side page (`app/(tabs)/collection/side/[sideKey].tsx`). */
  sidePage: {
    back: "Back to collection",
    owned: "Your jerseys",
    seasons: {
      span: (from: number, to: number) =>
        from === to ? `home jerseys from ${from}` : `home jerseys from ${from} to ${to}`,
      progress: (owned: number, total: number) => `${owned} of ${total} home jerseys`,
      owned: (season: string) => `The home jersey from ${season}`,
      wish: "+ Wish",
      wished: "Wished",
      wishLabel: (season: string) => `Wish for the home jersey from ${season}`,
      wishedLabel: (season: string) => `The home jersey from ${season} is on your wishlist`,
    },
  },
  afterHangUp: {
    unfinished: (count: number) => `${count} to go · finish them`,
    unfinishedLabel: (count: number) =>
      count === 1 ? "1 jersey to go. Finish it" : `${count} jerseys to go. Finish them`,
    /** A parked add with jerseys ready: "4 ready to hang up · 3 to go". */
    ready: (count: number) => `${count} ready to hang up`,
    readyLabel: (count: number) =>
      count === 1 ? "1 jersey is ready to hang up" : `${count} jerseys are ready to hang up`,
    missing: (count: number) => `${count} to go`,
    missingLabel: (count: number) => (count === 1 ? "1 jersey to go" : `${count} jerseys to go`),
  },
};

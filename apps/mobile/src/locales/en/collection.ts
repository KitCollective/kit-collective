import type { CollectionSort, CollectionView } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import type { RailGrouping } from "@/collection/rail-view-model";
import type { Copy } from "../index";

const views: Record<CollectionView, string> = {
  all: "All",
  open: "Open for bids",
  bids: "With bids",
  private: "Private",
};

const sorts: Record<CollectionSort, string> = {
  latest: "Recently added",
  club: "Club A–Z",
  seasonNewest: "Season, newest first",
  seasonOldest: "Season, oldest first",
};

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
    titleWithCount: (count: number) => `Collection, ${count} ${count === 1 ? "jersey" : "jerseys"}`,
    layoutSwitch: "View the collection as",
  },
  empty: {
    title: "The rack is empty",
    body: "Start with the jersey you love most.",
    camera: "Take photos",
    gallery: "Choose from photos",
  },
  error: {
    title: "We can't load your collection",
    body: "Your jerseys are still there. Try again in a moment.",
    retry: "Try again",
  },
  offline: {
    title: "No connection",
    message: "You're seeing the collection as it was last time.",
  },
  loading: "Loading your collection",
  views,
  sorts,
  layouts,
  railGroupings,
  rail: {
    unknownDecade: "Unknown decade",
    decade: (shortYear: string) => `${shortYear}s`,
    noLeague: "No league",
  },
  tile: {
    bids: (count: number) => `${count} ${count === 1 ? "bid" : "bids"}`,
    private: "Private",
  },
  noResult: {
    all: (team: string | null) => `No ${jerseysOf(team)}`,
    open: (team: string | null) => `No ${jerseysOf(team)} open for bids`,
    bids: (team: string | null) => `No ${jerseysOf(team)} with bids`,
    private: (team: string | null) => `No private ${jerseysOf(team)}`,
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
  clearView: (label: string) => `Clear view ${label}`,
  favoritesMeta: (count: number) => `${count} ${count === 1 ? "jersey" : "jerseys"}`,
};

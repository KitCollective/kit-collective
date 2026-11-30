import type { CollectionSort, CollectionView } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import type { RailGrouping } from "@/collection/rail-view-model";

const views: Record<CollectionView, string> = {
  all: "Alle",
  open: "Åbne for bud",
  bids: "Med bud",
  private: "Private",
};

const sorts: Record<CollectionSort, string> = {
  latest: "Senest tilføjet",
  club: "Klub A–Å",
  seasonNewest: "Sæson nyeste først",
  seasonOldest: "Sæson ældste først",
};

const layouts: Record<CollectionLayout, string> = {
  grid: "Gitter",
  rail: "Stativ",
};

const railGroupings: Record<RailGrouping, string> = {
  team: "Hold",
  decade: "Årti",
  league: "Liga",
};

/** The noun of a filtered-empty title: every jersey, or one team's. */
const jerseysOf = (team: string | null) => (team === null ? "trøjer" : `${team}-trøjer`);

export const collection = {
  header: {
    title: "Samling",
    add: "Tilføj trøje",
    titleWithCount: (count: number) => `Samling, ${count} trøjer`,
    layoutSwitch: "Vis samlingen som",
  },
  /** Samling's system states (Paper page 20: "14 Tom samling", "Fejl, prøv igen", "Offline-banner"). */
  empty: {
    title: "Stativet er tomt",
    body: "Start med den trøje, du holder mest af.",
    camera: "Tag billeder",
    gallery: "Vælg fra fotos",
  },
  error: {
    title: "Vi kan ikke hente din samling",
    body: "Dine trøjer er der stadig. Prøv igen om lidt.",
    retry: "Prøv igen",
  },
  offline: {
    title: "Ingen forbindelse",
    message: "Du ser samlingen, som den så ud sidst.",
  },
  loading: "Henter din samling",
  views,
  sorts,
  layouts,
  railGroupings,
  rail: {
    unknownDecade: "Ukendt årti",
    decade: (shortYear: string) => `${shortYear}’erne`,
    noLeague: "Uden liga",
  },
  tile: {
    bids: (count: number) => `${count} bud`,
    private: "Privat",
  },
  noResult: {
    all: (team: string | null) => `Ingen ${jerseysOf(team)}`,
    open: (team: string | null) => `Ingen ${jerseysOf(team)} åbne for bud`,
    bids: (team: string | null) => `Ingen ${jerseysOf(team)} med bud`,
    private: (team: string | null) => `Ingen private ${jerseysOf(team)}`,
    showAll: "Vis alle trøjer",
  },
  crestFilter: {
    all: "Alle",
    allPrint: "ALLE",
  },
  viewSort: {
    title: "Vis og sortér",
    view: "Vis",
    sort: "Sortér",
  },
  clearView: (label: string) => `Ryd visning ${label}`,
  favoritesMeta: (count: number) => `${count} trøjer`,
};

import type { CollectionFilterType, CollectionShowOnly } from "@/collection/collection-filter";
import type { CollectionSort } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import type { RailGrouping } from "@/collection/rail-view-model";

const sorts: Record<CollectionSort, string> = {
  newest: "Nyeste",
  oldestSeason: "Ældste sæson",
  sideAZ: "Hold A–Å",
};

const filterTypes: Record<CollectionFilterType, string> = {
  home: "Hjemme",
  away: "Ude",
  third: "Tredje",
  gk: "Målmand",
};

const showOnly: Record<CollectionShowOnly, string> = {
  openForBids: "Åben for bud",
  playerPrint: "Med spillertryk",
  signed: "Signeret",
  missingData: "Mangler data",
};

const decade = (shortYear: string) => `${shortYear}’erne`;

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
  },
  /** Samling's system states (Paper page 20: "14 Tom samling", "Fejl, prøv igen", "Offline-banner"). */
  empty: {
    title: "Stativet er tomt",
    add: "Tilføj trøje",
  },
  error: {
    title: "Vi kan ikke hente din samling",
    body: "Dine trøjer er der stadig. Prøv igen om lidt.",
    retry: "Prøv igen",
  },
  offline: {
    label: "Offline",
    hint: "Du ser samlingen, som den så ud sidst.",
  },
  loading: "Henter din samling",
  /** Samling 2.1: "N trøjer · N hold · ældste fra YYYY". */
  summary: {
    jerseys: (count: number) => `${count} ${count === 1 ? "trøje" : "trøjer"}`,
    sides: (count: number) => `${count} hold`,
    oldestFrom: (year: number) => `ældste fra ${year}`,
    separator: " · ",
  },
  search: {
    placeholder: "Søg i samlingen",
    clear: "Ryd søgning",
  },
  /** The tool row under the summary line (Samling 2.1 → A). */
  toolRow: {
    sortTitle: "Sortér",
    sortPill: (current: string) => `Sortér, ${current}`,
    filter: "Filtrér",
    showAs: (layout: string) => `Vis som ${layout}`,
  },
  /** "Alle N", then one chip per side; a tap opens the side's page. */
  sideChips: {
    accessibilityLabel: (label: string, count: number) =>
      `${label}, ${count} ${count === 1 ? "trøje" : "trøjer"}`,
  },
  sorts,
  /** The sheet "Filtrér" (Samling 2.1 → B Filtre). */
  filter: {
    title: "Filtrér",
    reset: "Nulstil",
    show: (count: number) => `Vis ${count} ${count === 1 ? "trøje" : "trøjer"}`,
    groups: {
      decade: "Årti",
      type: "Type",
      showOnly: "Vis kun",
    },
    decade: (start: number) => decade(String(start % 100).padStart(2, "0")),
    types: filterTypes,
    showOnly,
    remove: (label: string) => `Fjern filter ${label}`,
  },
  layouts,
  railGroupings,
  rail: {
    unknownDecade: "Ukendt årti",
    decade,
    noLeague: "Uden liga",
  },
  tile: {
    new: "Ny",
    bids: (count: number) => `${count} bud`,
    missingSeason: "Mangler sæson",
    missingSide: "Mangler hold",
    private: "Privat",
  },
  noResult: {
    title: (team: string | null) => `Ingen ${jerseysOf(team)} fundet`,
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
  /** Profil's active filter chip (`ActiveViewChip`): it takes the filter off again. */
  clearView: (label: string) => `Fjern filter ${label}`,
  favoritesMeta: (count: number) => `${count} trøjer`,
  /** Samling 2.1 C: the side page (`app/(tabs)/collection/side/[sideKey].tsx`). */
  sidePage: {
    back: "Tilbage til samlingen",
    owned: "Dine trøjer",
    seasons: {
      span: (from: number, to: number) =>
        from === to ? `hjemmetrøjer fra ${from}` : `hjemmetrøjer fra ${from} til ${to}`,
      progress: (owned: number, total: number) => `${owned} af ${total} hjemmetrøjer`,
      owned: (season: string) => `Hjemmetrøjen fra ${season}`,
      wish: "+ Ønsk",
      wished: "Ønsket",
      wishLabel: (season: string) => `Ønsk hjemmetrøjen fra ${season}`,
      wishedLabel: (season: string) => `Hjemmetrøjen fra ${season} er på din ønskeliste`,
    },
  },
  afterHangUp: {
    unfinished: (count: number) => `${count} mangler · gør dem færdige`,
    unfinishedLabel: (count: number) =>
      count === 1 ? "1 trøje mangler. Gør den færdig" : `${count} trøjer mangler. Gør dem færdige`,
    /** A parked add with jerseys ready: "4 klar til at hænge op · 3 mangler". */
    ready: (count: number) => `${count} klar til at hænge op`,
    readyLabel: (count: number) =>
      count === 1 ? "1 trøje er klar til at hænge op" : `${count} trøjer er klar til at hænge op`,
    missing: (count: number) => `${count} mangler`,
    missingLabel: (count: number) => (count === 1 ? "1 trøje mangler" : `${count} trøjer mangler`),
  },
};

import type { GenvejeFacetKind } from "@/components/genveje-sheet-logic";

const fieldLabels: Record<GenvejeFacetKind, string> = {
  country: "Land",
  league: "Liga",
  club: "Klub",
  player: "Spiller",
};

const pickerTitles: Record<GenvejeFacetKind, string> = {
  country: "Vælg land",
  league: "Vælg liga",
  club: "Vælg klub",
  player: "Vælg spiller",
};

const searchPlaceholders: Record<GenvejeFacetKind, string> = {
  country: "Søg land",
  league: "Søg liga",
  club: "Søg klub",
  player: "Søg spiller",
};

export const shortcuts = {
  listTitle: "Genveje",
  createTitle: "Ny genvej",
  andHelper: "Valgte felter kombineres med OG — en trøje skal matche alle valgte felter.",
  fieldLabels,
  pickerTitles,
  searchPlaceholders,
  unnamedFacet: (fieldLabel: string, shortId: string) => `${fieldLabel} ${shortId}`,
  add: "Tilføj",
  nameLabel: "Navn (valgfrit)",
  namePlaceholder: "Eget navn",
  save: "Gem",
  edit: "Rediger",
  remove: "Slet",
  drag: "Flyt",
  moveDown: "Flyt ned",
  moveUp: "Flyt op",
  chips: {
    viewAndSort: "Vis og sortér",
    viewAndSortActive: (view: string, count: number) => `Vis og sortér, ${view}, ${count}`,
    clearView: (view: string) => `Ryd visning ${view}`,
    all: "Alle",
    customizeLabel: "Tilpas genveje",
    customize: "Tilpas",
  },
};

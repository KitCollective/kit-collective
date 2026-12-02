import type { GenvejeFacetKind } from "@/components/genveje-sheet-logic";
import type { Copy } from "../index";

const fieldLabels: Record<GenvejeFacetKind, string> = {
  country: "Country",
  league: "League",
  club: "Club",
  player: "Player",
};

const pickerTitles: Record<GenvejeFacetKind, string> = {
  country: "Choose a country",
  league: "Choose a league",
  club: "Choose a club",
  player: "Choose a player",
};

const searchPlaceholders: Record<GenvejeFacetKind, string> = {
  country: "Search for a country",
  league: "Search for a league",
  club: "Search for a club",
  player: "Search for a player",
};

export const shortcuts: Copy["shortcuts"] = {
  listTitle: "Shortcuts",
  createTitle: "New shortcut",
  andHelper: "Chosen fields are combined with AND — a jersey must match every chosen field.",
  fieldLabels,
  pickerTitles,
  searchPlaceholders,
  unnamedFacet: (fieldLabel: string, shortId: string) => `${fieldLabel} ${shortId}`,
  add: "Add",
  nameLabel: "Name (optional)",
  namePlaceholder: "Your own name",
  save: "Save",
  edit: "Edit",
  remove: "Delete",
  drag: "Move",
  moveDown: "Move down",
  moveUp: "Move up",
  chips: {
    viewAndSort: "View and sort",
    viewAndSortActive: (view: string, count: number) => `View and sort, ${view}, ${count}`,
    clearView: (view: string) => `Clear view ${view}`,
    all: "All",
    customizeLabel: "Customize shortcuts",
    customize: "Customize",
  },
};

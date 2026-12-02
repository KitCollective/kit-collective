import type { Copy } from "../index";

export const catalog: Copy["catalog"] = {
  searchFailed: "Couldn't search the catalog.",
  signedOut: "Log in to search the catalog.",
  picker: {
    close: "Close",
    clearSearch: "Clear search",
    noResults: "No results.",
    nationalTeam: "National team",
    notSelected: (placeholder: string) => `${placeholder} not selected`,
  },
  club: {
    title: "Choose a club or national team",
    search: "Search for a club or national team",
    noMatches: "No clubs or national teams match.",
  },
  player: {
    title: "Choose a player",
    search: "Search for a player or number",
    noMatches: "No players match.",
    chooseClub: "Choose a club to see its players.",
  },
  season: {
    title: "Choose a season",
    empty: "No seasons for this club.",
    otherDecade: "Other",
    decade: (decade: number) => `${decade}s`,
  },
  facet: {
    back: "Back",
    close: "Close",
    searchFailed: "Couldn't search the catalog. Try again.",
    mostUsed: "Most used",
  },
  miss: {
    banner: (hint: string) => `“${hint}” isn't in the catalog yet. Your draft is saved.`,
    bannerUnknown: "The club isn't in the catalog yet. Your draft is saved.",
    sheet: (hint: string) => `“${hint}” isn't in the catalog yet. Search yourself below.`,
    sheetUnknown: "The club isn't in the catalog yet.",
  },
};

export const catalog = {
  searchFailed: "Kunne ikke søge i kataloget.",
  signedOut: "Log ind for at søge i kataloget.",
  picker: {
    close: "Luk",
    clearSearch: "Ryd søgning",
    noResults: "Ingen resultater.",
    nationalTeam: "Landshold",
    notSelected: (placeholder: string) => `${placeholder} ikke valgt`,
  },
  club: {
    title: "Vælg klub eller landshold",
    search: "Søg klub eller landshold",
    noMatches: "Ingen klubber eller landshold matcher.",
  },
  player: {
    title: "Vælg spiller",
    search: "Søg spiller eller nummer",
    noMatches: "Ingen spillere matcher.",
    chooseClub: "Vælg en klub for at se spillere.",
  },
  season: {
    title: "Vælg sæson",
    empty: "Ingen sæsoner for denne klub.",
    otherDecade: "Andre",
    decade: (decade: number) => `${decade}'erne`,
  },
  facet: {
    back: "Tilbage",
    close: "Luk",
    searchFailed: "Kunne ikke søge i kataloget. Prøv igen.",
    mostUsed: "Mest brugte",
  },
  miss: {
    banner: (hint: string) => `«${hint}» findes ikke i kataloget endnu. Dit draft bliver gemt.`,
    bannerUnknown: "Klubben findes ikke i kataloget endnu. Dit draft bliver gemt.",
    sheet: (hint: string) => `«${hint}» findes ikke i kataloget endnu. Søg selv nedenfor.`,
    sheetUnknown: "Klubben findes ikke i kataloget endnu.",
  },
};

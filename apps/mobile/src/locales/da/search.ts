import type { CollectionDiscoverCatalogDrill } from "@kit/api-contract";

const jerseyCount = (count: number) => (count === 1 ? "1 trøje" : `${count} trøjer`);

const drillFallbackTitles: Record<CollectionDiscoverCatalogDrill["kind"], string> = {
  club: "Klub",
  national_team: "Landshold",
  player: "Spiller",
  kit: "Kit",
};

export const search = {
  title: "Søg",
  placeholder: "Klub, spiller eller sæson",
  back: "Tilbage",
  clear: "Ryd søgning",
  openForBid: "Åbne for bud",
  recentlySeen: "Senest sete",
  seeAll: "Se alle",
  collectors: "Samlere",
  jerseys: "Trøjer",
  loading: "Henter Søg",
  retry: "Prøv igen",
  offlineTitle: "Du er offline",
  offlineBody: "Søg kræver forbindelse.",
  errorTitle: "Søg kunne ikke hentes",
  emptyTitle: "Ingen trøjer at browse",
  emptyBody: "Når andre samlere gemmer synlige trøjer, vises de her.",
  noResultsTitle: "Ingen resultater",
  noResultsBody: "Prøv et andet klub-, landsholds-, kit-, spiller- eller samlernavn.",
  noOpenForBidTitle: "Ingen trøjer åbne for bud",
  noOpenForBidBody: "Når andre samlere åbner en trøje for bud, vises den her.",
  notFoundTitle: "Ikke fundet",
  jerseyCount,
  teams: {
    mine: "Dine hold",
    popular: "Klubber og landshold",
  },
  collectorCounts: (jerseys: number, openForBid: number) =>
    `${jerseys} trøjer · ${openForBid} åbne for bud`,
  hitKinds: {
    club: "Klub",
    nationalTeam: "Landshold",
    player: "Spiller",
    kit: "Kit",
    collector: "Samler",
  },
  drill: {
    fallbackTitles: drillFallbackTitles,
    failedTitle: "Siden kunne ikke hentes",
    notFoundBody: "Denne katalogside findes ikke.",
    noJerseysTitle: "Ingen trøjer",
    noJerseysBody: "Ingen synlige trøjer matcher denne katalogside.",
  },
  wishOffer: {
    title: "Ingen åbne for bud",
    action: "Ønsk denne",
    owners: (owners: number) =>
      owners === 0
        ? "Ingen samlere har den endnu."
        : `${owners} ${owners === 1 ? "samler" : "samlere"} har den.`,
  },
  side: {
    allSeasons: "Alle",
    countLine: (jerseys: number, openForBid: number) => {
      const open =
        openForBid === 0
          ? "ingen åbne for bud"
          : `${openForBid} ${openForBid === 1 ? "åben" : "åbne"} for bud`;
      return `${jerseyCount(jerseys)}, ${open}`;
    },
    openForBid: "Åben for bud",
    wishTitle: "Ønsk en trøje",
    wishCaption: "Få besked, når den findes",
  },
  collectorTabs: {
    all: (count: number) => `Alle ${count}`,
    openForBid: (count: number) => `Åbne for bud ${count}`,
  },
  moderation: {
    failure: "Handlingen kunne ikke gennemføres.",
    done: "Handlingen er gennemført.",
    ok: "OK",
    more: "Mere",
    close: "Luk",
    cancel: "Annuller",
    report: "Rapportér",
    block: (handle: string) => `Blokér ${handle}`,
    reportConfirm: {
      title: (handle: string) => `Rapportér ${handle}?`,
      consequence: "KitCollective får besked.",
      confirmLabel: "Rapportér",
    },
    blockConfirm: {
      title: (handle: string) => `Blokér ${handle}?`,
      consequence: "I ser ikke længere hinandens trøjer, og jeres samtale skjules.",
      confirmLabel: "Blokér",
    },
  },
  jersey: {
    failedTitle: "Trøjen kunne ikke hentes",
    notFoundBody: "Trøjen findes ikke",
    favoriteAlertTitle: "Favorit",
    favoriteFailed: "Favoritten kunne ikke opdateres.",
    saveFavorite: "Gem favorit",
    removeFavorite: "Fjern favorit",
    more: "Mere",
    photoLabel: (title: string, position: number, total: number) =>
      `${title}, foto ${position} af ${total}`,
    photoCountLabel: (position: number, total: number) => `Foto ${position} af ${total}`,
    photoCount: (position: number, total: number) => `${position} af ${total}`,
    sizeCaption: "Størrelse",
    badgeCaption: "Badge",
    ownerLabel: (handle: string, caption: string) => `Ejer, ${handle}, ${caption}`,
  },
  peer: {
    moreActions: "Flere handlinger",
    failedTitle: "Profilen kunne ikke hentes",
    notFoundBody: "Profilen findes ikke.",
    writeMessage: "Skriv besked",
    noJerseysTitle: "Ingen trøjer endnu",
    noOpenForBidBody: "Samleren har ingen trøjer åbne for bud.",
    noVisibleBody: "Samleren har ingen synlige trøjer.",
  },
  bid: {
    send: "Send bud",
    sendAmount: (amount: number) => `Send bud på ${amount} kr`,
    yourBid: "Dit bud",
    awaitingReply: "Afventer svar",
    amount: (amountDkk: number) => `${amountDkk} kr`,
    unit: "kr",
    sentTo: (handle: string) => `Dit bud er sendt til ${handle}`,
    from: (handle: string) => `Fra ${handle}`,
    size: (size: string) => `str. ${size}`,
    delivery: (handle: string) => `${handle} får dit bud i Indbakke. Det er ikke et køb.`,
    failedStillOpen: "Buddet kunne ikke sendes. Tjek at trøjen stadig er åben for bud.",
    failed: "Buddet kunne ikke sendes.",
    keyboardDone: "Færdig",
    chip: (step: number) => (step < 0 ? `− ${-step}` : `+ ${step}`),
    chipName: (step: number) => (step < 0 ? `Træk ${-step} kr fra` : `Læg ${step} kr til`),
    noteEmpty: "Skriv en note til buddet",
    noteEdit: "Ret",
    noteEditName: "Ret noten til buddet",
    noteTitle: "Note til buddet",
    notePlaceholder: "Fx hvornår du kan hente trøjen",
    noteSave: "Gem",
    noteClose: "Luk",
  },
};

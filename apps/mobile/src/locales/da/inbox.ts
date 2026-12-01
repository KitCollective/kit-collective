const jerseyCount = (count: number) => (count === 1 ? "1 trøje" : `${count} trøjer`);

/** The jersey a Bud is on, as it follows the Collector's Handle in a spoken name. */
const onJersey = (jersey: string | null) => (jersey ? ` på ${jersey}` : "");

/** The amount as it follows "buddet" in a system line. */
const ofAmount = (amount: number | null) => (amount ? ` på ${amount} kr` : "");

export const inbox = {
  title: "Indbakke",
  loading: "Henter din indbakke",
  sections: {
    waiting: "Venter på dit svar",
    conversations: "Samtaler",
  },
  empty: {
    title: "Ingen samtaler endnu",
    body: "En samtale starter med et bud eller en besked.",
    find: "Find trøjer",
    openForBid: "Åbn for bud",
  },
  pickConversation: {
    title: "Vælg en samtale",
    body: "Tråde vises her, når du vælger en fra listen.",
  },
  jerseyBids: {
    title: "Bud",
    back: "Tilbage",
    loadFailed: "Buddene kunne ikke hentes.",
    yours: "Din trøje",
    heading: (count: number) => `${count} bud venter på dit svar`,
  },
  amount: (amount: number | string) => `${amount} kr`,
  row: {
    newMessage: "Ny besked",
    image: "Billede",
    unread: "ulæst",
    /** "Arsenal 11/12, hjemme": club, season and type of a jersey with waiting bids. */
    jerseyLine: (club: string, season: string, type: string) =>
      `${club} ${season}, ${type.toLowerCase()}`,
    jerseyBidsCaption: (count: number, handle: string) =>
      count === 1 ? `1 bud fra ${handle}` : `${count} bud, højest fra ${handle}`,
    jerseyBidsName: (jersey: string, count: number, amount: string, handle: string) =>
      count === 1
        ? `${jersey}, 1 bud på ${amount} fra ${handle}`
        : `${jersey}, ${count} bud, højest ${amount} fra ${handle}`,
    bidName: (handle: string, amount: string, time: string) =>
      `Bud fra ${handle}, ${amount}, ${time}`,
    outgoingPending: (amount: string) => `Dit bud på ${amount} · Afventer svar`,
    outgoingAccepted: (amount: string) => `Bud accepteret · ${amount}`,
    outgoingDeclined: (amount: string) => `Bud afvist · ${amount}`,
    incomingPending: (amount: string) => `Bud på ${amount} · Afventer dit svar`,
    incomingAccepted: (amount: string) => `Du accepterede buddet · ${amount}`,
    incomingDeclined: (amount: string) => `Du afviste buddet · ${amount}`,
  },
  /** How long ago, as short as a row has room for. */
  age: {
    minutes: (count: number) => `${count} min`,
    hours: (count: number) => `${count} t`,
    days: (count: number) => `${count} d`,
  },
  photoOf: (handle: string) => `Billede af ${handle}`,
  chrome: {
    back: "Tilbage",
    more: "Mere",
  },
  conversation: {
    loadFailed: "Samtalen kunne ikke hentes.",
    notFound: "Samtalen findes ikke",
    sendFailure: "Beskeden kunne ikke sendes.",
    bidAnswerFailure: "Buddet kunne ikke opdateres.",
  },
  thread: {
    today: "I dag",
    yesterday: "I går",
    jerseyUnavailable: "Trøjen er ikke længere tilgængelig",
    jerseyGone: "Trøjen er gået til en anden samler.",
    referenceCaption: "Om trøjen",
    referenceDismiss: "Fjern trøjen",
    writeTo: (handle: string) => `Skriv til ${handle}`,
    acceptedByYou: (amount: number | null, handle: string) =>
      `Du accepterede buddet${ofAmount(amount)}. Aftal betaling og levering med ${handle} her i tråden.`,
    acceptedByPeer: (handle: string, amount: number | null) =>
      `${handle} accepterede dit bud${ofAmount(amount)}. Aftal betaling og levering med ${handle} her i tråden.`,
  },
  bubble: {
    image: "Billede",
    message: "Besked",
    sent: (name: string, time: string) => `${name}, ${time}, sendt`,
    received: (name: string, time: string) => `${name}, ${time}, modtaget`,
  },
  bidCard: {
    accept: "Accepter",
    decline: "Afvis",
    sendNewBid: "Send nyt bud",
    pending: "Afventer svar",
    accepted: "Accepteret",
    declined: "Afvist",
    youBid: "Du bød",
    bidsOnYours: (handle: string) => `${handle} byder på din trøje`,
    youBidTo: (who: string, handle: string) => `${who} til ${handle}`,
    noteName: (note: string) => `Note: ${note}`,
    acceptName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Accepter bud fra ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    declineName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Afvis bud fra ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    sendNewBidName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Send nyt bud til ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    openJersey: (title: string, meta: string) => `Åbn trøjen ${title}, ${meta}`,
  },
  composer: {
    closeReply: "Luk svar",
    addImage: "Tilføj billede",
    label: "Besked",
    placeholder: "Skriv en besked",
    send: "Send",
    imageReady: "Billede klar til afsendelse",
  },
  more: {
    title: "Mere",
    close: "Luk",
    cancel: "Annuller",
    jerseyCount,
    seeProfile: "Se profil",
    report: "Rapportér",
    block: (handle: string) => `Blokér ${handle}`,
    delete: "Slet samtale",
    caption:
      "Blokering skjuler samtalen for jer begge. Slet samtale fjerner den kun for dig — den anden kan stadig se tråden.",
    failure: "Noget gik galt. Prøv igen.",
    reported: "Samtalen er rapporteret",
    blockConfirm: {
      title: (handle: string) => `Blokér ${handle}?`,
      consequence: (handle: string) => `Samtalen med ${handle} skjules for jer begge.`,
      confirm: "Blokér",
    },
    deleteConfirm: {
      title: "Slet samtalen?",
      consequence: (handle: string) =>
        `Samtalen fjernes kun for dig. ${handle} kan stadig se tråden.`,
      confirm: "Slet samtale",
    },
  },
};

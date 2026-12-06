/** Indstillinger and the pages under it. check-mobile-profile-settings-hub scans this whole file. */
export const settings = {
  title: "Indstillinger",
  account: "Konto",
  email: "E-mail",
  loginWith: "Log ind med",
  aboutYou: "Om dig",
  birthday: "Fødselsdato",
  privateFact: "Valgfrit. Vises ikke for andre. Bruges kun til statistik.",
  app: "App",
  notifications: "Notifikationer",
  language: "Sprog",
  appearance: "Udseende",
  privacy: "Privatliv",
  privacyChoices: "Privatlivsvalg",
  blocked: "Blokerede samlere",
  dataConsent: "Data og samtykke",
  newJerseysPrivate: "Nye trøjer er private",
  exportCollection: "Hent din samling",
  helpAndContact: "Hjælp og kontakt",
  aboutKit: "Om KitCollective",
  logOut: "Log ud",
  deleteAccount: "Slet konto",
  version: (version: string) => `Version ${version}`,
  cancel: "Annuller",
  logOutTitle: "Log ud af KitCollective?",
  logOutSentence: "Din samling og dine favoritter bliver gemt.",
  logOutEverywhere: "Log ud på alle enheder",
  logOutEverywhereFailed: "Kunne ikke logge ud på alle enheder. Prøv igen.",
  deleteTitle: "Slet din konto?",
  deleteFailed: "Kunne ikke slette kontoen. Prøv igen.",
  /** `jerseyCount` is null when it could not be fetched. */
  deleteConsequence: (jerseyCount: number | null) => {
    const jerseys =
      jerseyCount === null || jerseyCount === 0
        ? "alle dine trøjer"
        : jerseyCount === 1
          ? "din trøje"
          : `alle ${jerseyCount} trøjer`;
    return `Din profil og ${jerseys} slettes permanent. Det kan ikke fortrydes.`;
  },
  deleteSubscription: (store: string) => `Et abonnement skal du selv opsige i ${store}.`,
  googlePlay: "Google Play",
  appStore: "App Store",
  languageNames: { da: "Dansk", en: "English", sv: "Svenska", no: "Norsk" },
  appearanceNames: { system: "System", light: "Lys", dark: "Mørk" },
  /** Words of the page 20 boards "Notifikationer" and "Notifikationer · Push slået fra". */
  notificationList: {
    push: "Push",
    mail: "Mail",
    trade: "Handel",
    bids: "Nye bud og svar",
    messages: "Beskeder",
    wishes: "Ønsker og favoritter",
    wishMatches: "Et ønske dukker op",
    favoriteOpened: "Favorit åbner for bud",
    fromKit: "Fra KitCollective",
    news: "Nyheder og tips",
    alwaysTitle: "Sendes altid",
    always:
      "Loginkoder, ændringer på din konto, fjernede trøjer og beskeder om dit KitCollective+.",
    blockedTitle: "Push er slået fra",
    blockedBody:
      "Din telefon blokerer notifikationer fra KitCollective, så du får ikke besked om nye bud.",
    openSettings: "Åbn telefonens indstillinger",
  },
  privacyScreen: {
    title: "Privatlivsvalg",
    personalised: "Forslag ud fra din samling",
    personalisedHelper: "Søg viser dine klubber og trøjer, der passer til dem.",
    recentlySeen: "Husk, hvad jeg har set",
    recentlySeenHelper: "Senest sete trøjer vises i Søg. Slår du fra, slettes listen.",
    notifications: "Notifikationer og mails",
  },
  consent: {
    title: "Data og samtykke",
    section: "Samtykke",
    dataSection: "Dine data",
    myData: "Se mine data",
    save: "Gem mine valg",
    loadFailed: "Kunne ikke hente dit samtykke.",
  },
  accountData: {
    title: "Mine data",
    jerseys: (count: number): string => (count === 1 ? "trøje i samlingen" : "trøjer i samlingen"),
    username: "Brugernavn",
    email: "E-mail",
    loadFailed: "Kunne ikke hente dine data.",
  },
  help: {
    title: "Hjælp og kontakt",
    shortAnswers: "Korte svar",
    notFound: "Fandt du ikke svaret?",
    write: "Skriv til os",
    report: "Meld en fejl",
    bugSubject: "Fejl i KitCollective",
    questions: {
      visible: {
        question: "Kan andre se alle mine trøjer?",
        answer: "Nej. En trøje, du har sat til Privat, kan kun du se, og den kan ikke få bud.",
      },
      bids: {
        question: "Hvordan får jeg ikke flere bud?",
        answer: "Slå Åben for bud fra på trøjen, eller sæt trøjen til Privat.",
      },
      block: {
        question: "Hvordan blokerer jeg en samler?",
        answer:
          "Åbn en af samlerens trøjer eller jeres samtale, tryk på Mere, og vælg Blokér. Du fjerner blokeringen igen under Blokerede samlere i Indstillinger.",
      },
      // Proposal (ADR-0075), not in the design lock: Nicklas approves the words.
      messages: {
        question: "Kan KitCollective læse mine beskeder?",
        answer:
          "Kun hvis en samler anmelder jeres samtale. Så kan en medarbejder hos KitCollective læse netop den samtale for at behandle anmeldelsen. Det kræver en begrundelse, og hver læsning bliver registreret med medarbejderens navn. En samtale, som ingen har anmeldt, læser vi ikke, medmindre loven kræver det.",
      },
      subscription: {
        question: "Stopper abonnementet, hvis jeg sletter?",
        answer: (store: string) => `Nej. Et abonnement skal du selv opsige i ${store}.`,
      },
    },
  },
  about: {
    title: "Om KitCollective",
    name: "KitCollective",
    tagline: "Til dig, der samler på fodboldtrøjer.",
    terms: "Vilkår",
    privacy: "Privatlivspolitik",
    version: "Version",
  },
  exportScreen: {
    title: "Hent din samling",
    heading: (count: number) => `${count === 1 ? "1 trøje" : `${count} trøjer`} i én liste`,
    caption: "Med billeder, fx til din forsikring.",
    format: "Filtype",
    pdf: "PDF",
    csv: "Regneark",
    fetch: "Hent liste",
    failed: "Kunne ikke hente listen. Prøv igen.",
    more: (count: number) => (count === 1 ? "og 1 trøje mere" : `og ${count} trøjer mere`),
    size: (size: string) => `Str. ${size}`,
    condition: (condition: number) => `Stand ${condition}`,
    emptyTitle: "Ingen trøjer endnu",
    emptyBody: "Når du har gemt en trøje, kan du hente din samling her.",
  },
  emailChange: {
    screen: "Skift e-mail",
    title: "Din nye e-mail",
    current: (masked: string) => `Nu bruger du ${masked}.`,
    field: "Ny e-mail",
    send: "Send kode",
    sendFailed: "Kunne ikke sende koden",
    confirmFailed: "Kunne ikke bekræfte koden",
    // Design-system gap (KIT-510): this copy is not locked. "taken" says nothing about who has an
    // account, the same as the sign-in door.
    problems: {
      invalid: "Skriv en gyldig e-mailadresse.",
      same: "Det er allerede din e-mail.",
      taken: "Den e-mail kan ikke bruges. Prøv en anden.",
      wrong: "Koden passer ikke. Prøv igen, eller få en ny.",
      expired: "Koden er udløbet. Tryk på Send ny kode for at få en ny.",
      failed: "Noget gik galt. Prøv igen.",
    },
  },
  blockedList: {
    emptyTitle: "Du har ikke blokeret nogen",
    emptyBody: "Du kan blokere en samler fra deres profil. Så dukker de op her.",
    lift: "Fjern blokering",
    liftTitle: (handle: string) => `Fjern blokeringen af ${handle}?`,
    liftSentence: (handle: string) => `${handle} kan igen se din samling og skrive til dig.`,
    liftFailed: "Kunne ikke fjerne blokeringen. Prøv igen.",
  },
};

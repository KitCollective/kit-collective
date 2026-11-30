export const firstSession = {
  welcome: {
    /** Set a line at a time: two lines of print in one text sit too far apart. */
    headlineLines: ["Hæng din", "samling op"],
    body: "Tag billeder af trøjerne. Vi finder klub og sæson.",
    start: "Kom i gang",
    haveAccount: "Jeg har allerede en konto",
    /** Spoken name of a jersey on the rail. */
    exampleTile: (club: string, season: string, type: string) =>
      `Prøv med ${club} ${season}, ${type}`,
  },
  demo: {
    /** The made-up club of the bundled examples. */
    club: "Eksempel FC",
    rows: {
      club: "Klub",
      season: "Sæson",
      type: "Type",
    },
    exampleMark: "Eksempel, ikke gemt",
    exampleMarkWithTime: (time: string) => `Eksempel, ikke gemt. ${time}`,
    readInSeconds: (seconds: number) => `Læst på ${seconds} sek.`,
    start: "Kom i gang",
    another: "Prøv en anden trøje",
  },
  /** Source sheet over the welcome screen, opened by Kom i gang. */
  source: {
    title: "Tilføj trøje",
    sentence: "Op til tre billeder bliver én trøje.",
    options: {
      camera: { title: "Tag billede", helper: "Fotografér trøjen med kameraet nu." },
      library: { title: "Fotobibliotek", helper: "Vælg billeder fra dit fotobibliotek." },
      files: { title: "Filer", helper: "Vælg billeder fra Filer." },
    },
    optionSpoken: (title: string, helper: string) => `${title}. ${helper}`,
    cancel: "Annuller",
  },
  analysing: {
    title: "Læser trøjen",
    caption: "Vi finder klub, sæson og type.",
    fillSelf: "Udfyld selv i stedet",
    /** Title and body of the analysing or failed state, read as one. */
    titleAndBody: (title: string, body: string) => `${title}. ${body}`,
  },
  /** Own photo only: Vision could not recognise the jersey. */
  visionFailed: {
    title: "Vision kunne ikke genkende trøjen",
    body: "Dit foto er stadig her. Udfyld selv, eller prøv et andet foto.",
    fillSelf: "Udfyld selv",
    tryAnother: "Prøv et andet foto",
  },
  /** One sheet for every way into an account. */
  door: {
    title: "Kom i gang",
    emailLabel: "E-mail",
    emailPlaceholder: "dig@eksempel.dk",
    submit: "Fortsæt",
    close: "Luk",
    divider: "eller",
    emailInvalid: "Skriv en gyldig e-mail",
    terms: "Når du fortsætter, accepterer du vilkårene og privatlivspolitikken.",
    providers: {
      google: "Google",
      facebook: "Facebook",
    },
    /** Bottom toast when a provider sign-in is cancelled or fails. */
    socialCancelled: (provider: string) => `${provider}-login blev afbrudt`,
  },
  /** The e-mail code step. */
  code: {
    title: (digits: number, email: string) => `Indtast de ${digits} cifre, vi sendte til ${email}`,
    wrongEmail: "Forkert e-mail?",
    back: "Tilbage",
    resend: "Send igen",
    resendIn: (clock: string) => `Send igen om ${clock}`,
    resendExpired: "Send ny kode",
    wrong: "Koden passer ikke. Prøv igen, eller få en ny.",
    expired: "Koden er udløbet. Tryk på Send ny kode for at få en ny.",
    /** Spoken label for the boxes, e.g. "Kode, 3 af 6 cifre". */
    progress: (filled: number, digits: number) => `Kode, ${filled} af ${digits} cifre`,
    requestFailed: "Kunne ikke sende koden. Prøv igen.",
    verifyFailed: "Kunne ikke tjekke koden. Prøv igen.",
  },
  cookies: {
    title: "Cookies",
    necessary: "Nødvendige",
    necessaryStatus: "Altid aktive",
    analysis: "Analyse",
    analysisHelper: "Hjælper os med at forbedre appen.",
    marketing: "Marketing",
    marketingHelper: "Relevante tilbud og nyheder.",
    actions: {
      accept: "Acceptér alle",
      essential: "Kun nødvendige",
    },
    confirm: "Bekræft mine valg",
    saveFailed: "Kunne ikke gemme dit valg. Prøv igen.",
    dismiss: "Luk cookies",
  },
  jerseyDetails: {
    title: "Trøjens detaljer",
    intro: "Vælg klub, sæson og detaljer.",
    save: "Gem",
    /** When more than one unsaved jersey remains in the dump. */
    saveAndNext: "Gem og næste",
    jerseyTab: (position: number) => `Trøje ${position}`,
    jersey: "Trøje",
    photos: "Fotos",
    photoRequired: "Mindst ét foto er påkrævet.",
    photosRecommended: "Fire universelle fotos anbefales — ekstra Andet-fotos er valgfrie.",
    suggestionLoading: "Forslag indlæses",
    suggestion: (parts: string[]) => `Forslag: ${parts.join(" · ")}`,
    useSuggestion: "Brug",
    dismissSuggestion: "Luk",
    upgradeSoon: "Opgrader (kommer snart)",
    club: "Klub",
    chooseClub: "Vælg klub eller landshold",
    season: "Sæson",
    chooseSeason: "Vælg sæson",
    type: "Type",
    size: "Størrelse",
    moreDetails: "Flere detaljer",
    moreJerseys: "Flere trøjer i denne upload",
    moreJerseysHint: "Åbner binding af flere trøjer uden at vælge billeder igen",
    searchClub: "Søg klub eller landshold",
    searchFailed: "Kunne ikke søge i kataloget. Prøv igen.",
    retry: "Prøv igen",
    notes: "Noter",
    notesSessionOnly: "Noter gemmes i denne session. De sendes ikke med ved Gem endnu.",
    notesPlaceholder: "Noter om trøjen",
  },
  /** Samling on first arrival, before any jersey is saved. */
  firstArrival: {
    slot: "Tilføj din første trøje",
    note: "Eksemplet blev ikke gemt.",
  },
  /** Samling after the first Save. */
  resultCollection: {
    budCaption: "Bud kan lande i Indbakke i baggrunden.",
  },
};

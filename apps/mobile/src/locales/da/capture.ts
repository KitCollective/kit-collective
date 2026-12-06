import type { CaptureSource } from "@/capture/captureSourceFlow";

const photos = (count: number) => (count === 1 ? "1 foto" : `${count} fotos`);
const jerseys = (count: number) => (count === 1 ? "1 trøje" : `${count} trøjer`);
/** Two to twelve are written out, as in running Danish text. */
const numberWords = [
  "To",
  "Tre",
  "Fire",
  "Fem",
  "Seks",
  "Syv",
  "Otte",
  "Ni",
  "Ti",
  "Elleve",
  "Tolv",
];
const jerseyNumber = (position: number) => `Trøje ${position}`;
const photosWithoutJersey = (count: number) => `${photos(count)} uden trøje`;

const sources: Record<CaptureSource, { title: string; helper: string }> = {
  camera: { title: "Tag billeder", helper: "Kamera" },
  gallery: { title: "Vælg billeder", helper: "Fotos eller filer" },
};

export const capture = {
  common: {
    close: "Luk",
    back: "Tilbage",
    cancel: "Annuller",
    save: "Gem",
    addJersey: "Tilføj trøje",
    jerseyNumber,
    photoCount: photos,
    photosWithoutJersey,
  },
  source: {
    title: "Tilføj trøje",
    options: sources,
    optionLabel: (title: string, helper: string) => `${title}. ${helper}`,
  },
  chooser: {
    label: "Vision",
    helper: "Læser trøjen og udfylder for dig.",
    helperUpgrade: "Få mere med KitCollective+",
    captionOn: "Én trøje eller en hel bunke. Vision sorterer dem.",
    captionOff: "Én trøje eller en hel bunke. Du sorterer selv.",
    exhaustedNoDate: "Brugt op denne måned",
    months: ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"],
    renewalDate: (day: number, month: string) => `${day}. ${month}`,
    quotaLine: (remaining: number, cap: number) => `${remaining} af ${cap} tilbage denne måned`,
    exhaustedUntil: (date: string) => `Brugt op · fornyes ${date}`,
  },
  camera: {
    guide: "Hele trøjen i billedet, helst i dagslys",
    count: (taken: number, max: number) => `${taken} af ${max}`,
    shutter: "Tag billede",
    shutterHint: "Tager et foto til denne trøje",
    proceed: "Fortsæt",
    gallery: "Vælg fra galleri",
  },
  cameraDenied: {
    /** One printed line per entry. */
    title: ["Kameraet", "er slået fra"],
    body: "Slå kameraet til i Indstillinger, eller vælg billeder, du allerede har.",
    openSettings: "Åbn Indstillinger",
    gallery: "Vælg fra galleri",
  },
  uploadSource: {
    photos: "Fotos",
    files: "Filer",
    title: "Upload filer",
    message: "Vælg hvor billederne skal hentes fra.",
    gallery: "Galleri",
  },
  loading: {
    picking: "Åbner dine billeder …",
    building: "Forbereder trøjen …",
  },
  pick: {
    tabToday: "I dag",
    tabRecent: "Seneste",
    tabAlbums: "Albums",
    camera: "Kamera",
    title: "Vælg",
    body: "Forsider, rygge og mærker. Rækkefølgen er ligegyldig.",
    allAlbums: "Alle albums",
    noAlbums: "Ingen albums",
    count: (count: number) => photos(count),
    pickAll: "Vælg alle",
    unpickAll: "Fravælg alle",
    noPhotosToday: "Ingen fotos fra i dag",
    photoLabel: (position: number, total: number) => `Foto ${position} af ${total}`,
    failed: (count: number) =>
      count === 1
        ? "1 foto kunne ikke hentes og er fravalgt"
        : `${count} fotos kunne ikke hentes og er fravalgt`,
    choose: "Vælg fotos",
    sort: (count: number) => `Sortér ${photos(count)}`,
    use: (count: number) => `Brug ${photos(count)}`,
  },
  offline: {
    title: (count: number) => (count === 1 ? "1 foto er gemt" : `${count} fotos er gemt`),
    body: "Du er offline. Fotos bliver på telefonen, og Vision kan læse dem, når du er på nettet igen.",
    retry: "Prøv Vision igen",
    manual: "Udfyld selv",
  },
  prepare: {
    title: (count: number) => `Gør ${photos(count)} klar`,
    progressLabel: "Gør fotos klar",
    caption: "Fotos gøres mindre og sendes til Vision",
    answerMeanwhile: "Du kan svare på stand imens",
  },
  stage: {
    /** The add flow header's back while Vision works on: leaving does not stop it. */
    continueInBackground: "Fortsæt i baggrunden",
    /** Back once every photo is up: the server works on and sends one push when it is done. */
    leaveWithNotice: "Gå ud – vi giver besked",
    /** While photos still go up, back is "Luk": leaving would stop them. */
    uploadFirst: "Bliv her, til alle fotos er sendt",
    /** Asked before leaving when push is off (decided by Nicklas 2026-12-04). */
    leaveSheet: {
      title: "Slå beskeder til, så siger vi til, når dine trøjer er klar",
      blocked: "Beskeder er slået fra i telefonens indstillinger.",
      turnOn: "Slå beskeder til",
      stay: "Bliv her",
    },
    /** Beat 1: the picked photos fly onto the pile. */
    picked: (count: number) => `${photos(count)} valgt`,
    inPile: (placed: number, total: number) => `${placed} af ${total} i bunken`,
    /** Beat 3: one line after 5 s of grouping. */
    waitLine: "Vi kigger på kraver og sponsorer…",
    sizeQuestion: "Hvilken størrelse er de fleste i?",
  },
  /** Beat 4 of the add flow's stage: the stacks became rows, and Vision reads them. */
  rows: {
    readingTitle: "Læser dine trøjer",
    /** While jerseys are still found or read: "12 af 34 trøjer læst". */
    readArriving: (read: number, total: number) => `${read} af ${jerseys(total)} læst`,
    readCounter: (read: number, total: number, sides: number) =>
      `${read} af ${total} · ${sides} hold`,
    whichSeason: (side: string) => `${side} · hvilken sæson?`,
    whichType: (side: string) => `${side} · hvilken type?`,
    chooseSideMeta: (count: number) => `${photos(count)} · vælg hold`,
    otherSeason: "Andet",
    sizeAndCondition: "Størrelse og stand",
    looseCaption: (count: number): string =>
      count === 1 ? "Vision kunne ikke placere det" : "Vision kunne ikke placere dem",
    noneReady: "Ingen trøjer er klar endnu",
  },
  /** Beat 5 of the add flow's stage: the Collector's tap hangs the ready jerseys up. */
  finale: {
    hangingTitle: "Hænger trøjerne op",
    saving: (count: number) => `${jerseys(count)} gemmes…`,
    hungTitle: (count: number) =>
      count > 0 ? `${jerseys(count)} hængt op` : "Ingen trøjer kom op",
    inCollection: (count: number) => `${count} i samlingen`,
    missing: (count: number) => `${count} mangler`,
    failed: (count: number) => `${count} kom ikke op`,
    bigCaption: (sides: number) => `hængt op · ${sides} hold`,
    oldest: "Ældste trøje",
    playerPrint: "Med spillertryk",
    seeJerseys: "Se trøjerne",
    finishRest: (count: number) => `${count} mangler · gør dem færdige`,
    retryFailed: (count: number) => `${count} kom ikke op · Prøv igen`,
    progressLabel: "Hænger trøjer op",
  },
  sorting: {
    byHand: "Sortér selv i stedet",
    byHandShort: "Sortér selv",
    conditionQuestion: "Hvilken stand er de fleste i?",
    progressLabel: "Sorterer fotos",
    found: (count: number) => `${jerseys(count)} fundet`,
    readingJersey: "Læser trøjen",
    findingSeason: "Finder sæson",
    findingTitle: "Finder dine trøjer",
    leafing: (count: number) => `Bladrer i ${photos(count)}`,
    photosLeft: (count: number) => `${photos(count)} tilbage`,
    allSorted: (count: number) => `Alle ${photos(count)} er sorteret`,
    unknownJersey: "Ukendt trøje",
    chooseSide: "Vælg hold",
    chooseSeason: "Vælg sæson",
    counter: (placed: number, total: number) => `${placed} af ${total}`,
    skip: "Spring over",
    done: "Færdig",
    canClose: "Du kan lukke appen. Vi giver besked, når bunkerne er klar.",
    askForNotice: "Giv besked, når de er klar",
  },
  overview: {
    statusCheck: "Tjek",
    statusIncomplete: "Str. og stand",
    statusSaved: "Gemt",
    titleSaved: (count: number) => `${photos(count)} er gemt`,
    visionNoAnswer: "Vision svarede ikke",
    sort: "Sortér",
    uploadFailedTitle: (count: number) => `${photos(count)} blev ikke uploadet`,
    uploadFailedCaption: "De ligger stadig på telefonen",
    uploadRetry: "Prøv igen",
    retryVision: "Prøv Vision igen",
    sortYourself: "Sortér selv",
    seeCollection: "Se samlingen",
  },
  bulk: {
    title: jerseys,
    fixPiles: "Flyt fotos",
    asking: (count: number, missing: "piles" | "side" | "season" | "type" | null) =>
      `${jerseys(count)} mangler ${
        { piles: "et svar", side: "klub", season: "sæson", type: "type", none: "et svar" }[
          missing ?? "none"
        ]
      }`,
    checkNow: "Tjek",
    reading: (count: number) => `Vision læser ${jerseys(count)}`,
    hung: (count: number) => `${jerseys(count)} er hængt op`,
    seasonUnknown: "Sæson ?",
    pill: { piles: "Tjek bunke", side: "Tjek klub", season: "Tjek sæson", type: "Tjek type" },
    sameForAll: (count: number) => (count > 0 ? `Samme for alle ${count}` : "Samme for alle"),
    sharedSummary: (size: string | null, condition: number | null) =>
      size === null && condition === null
        ? "Vælg størrelse og stand"
        : [size ? `Str. ${size}` : null, condition === null ? null : `Stand ${condition}`]
            .filter(Boolean)
            .join(" · "),
    sharedOpen: "Vis størrelse og stand for alle",
    sharedClose: "Skjul størrelse og stand",
    tapHint: "Tryk på en trøje for at rette den",
    hang: (count: number) => (count > 0 ? `Hæng ${jerseys(count)} op` : "Hæng trøjer op"),
  },
  /** Board Bulk 6 · Hængt op. */
  hungUp: {
    titleLines: (count: number) => [
      count === 1 ? "En ny på" : `${numberWords[count - 2] ?? count} nye på`,
      "stativet",
    ],
    total: (count: number) => `Nu har du ${jerseys(count)}.`,
    seeCollection: "Se samlingen",
    more: "Tag flere",
    rest: "Fortsæt med resten",
    undo: "Fortryd ophængningen",
    undoFailed: "Kunne ikke fortryde",
    railLabel: (count: number) => `${jerseys(count)} på stativet`,
  },
  /** Board 15 Upload fejlede. */
  uploadFailed: {
    title: (count: number) => `${photos(count)} kom ikke med`,
    offline: "Forbindelsen røg.",
    refused: "Det kunne ikke gemmes.",
    restSaved: (count: number) =>
      count === 1 ? "Det andet foto er gemt." : `De andre ${count} er gemt.`,
    retry: (count: number) => (count === 1 ? "Prøv igen" : `Prøv de ${count} igen`),
    continueWith: (count: number) => `Fortsæt med ${count}`,
    back: "Tilbage til trøjerne",
    retryPhotoLabel: (jersey: number, position: number, total: number) =>
      `Prøv trøje ${jersey} igen, foto ${position} af ${total}`,
  },
  seasonCheck: {
    question: "Hvilken sæson er den fra?",
    skip: "Spring over",
    other: "Anden sæson",
    choose: "Vælg sæson",
    unknown: "Ved ikke",
    choices: "Sæson",
    photoLabel: (position: number, total: number) => `Foto ${position} af ${total}`,
    failed: "Kunne ikke hente sæsoner.",
    retry: "Prøv igen",
  },
  piles: {
    title: "Ret bunker",
    help: "Tryk på et foto, og tryk så, hvor det hører til.",
    undo: "Fortryd",
    moveHere: "Flyt hertil",
    newJersey: "+ Lav en ny trøje",
    done: "Færdig",
    photoLabel: (position: number, pile: string) => `Foto ${position}, ${pile}`,
  },
  parked: {
    today: "Fra i dag",
    yesterday: "Fra i går",
    daysAgo: (days: number) => `Fra ${days} dage siden`,
    loosePhotos: (count: number) => (count === 1 ? "1 løst foto" : `${count} løse fotos`),
    missingTitle: (count: number) => `${jerseys(count)} mangler`,
    continue: "Fortsæt",
  },
  unassigned: {
    title: "Fotos uden trøje",
    caption: "Vælg dem, der hører sammen",
    photoLabel: (position: number) => `Foto ${position}`,
    photoSelectedLabel: (position: number, badge: number) =>
      `Foto ${position}, valgt som nummer ${badge}`,
    newJersey: "Ny trøje",
    newJerseyOf: (count: number) => `Ny trøje af ${photos(count)}`,
    addToJersey: "Læg til en trøje",
    discard: "Slet",
    selected: (count: number) => `${photos(count)} valgt`,
    deleteTitle: (count: number) => `Slet ${photos(count)}?`,
    deleteConsequence: "Fotoene fjernes fra denne session. Det kan ikke fortrydes.",
    deleteConfirm: "Slet",
    full: "Fuld",
  },
  confirm: {
    title: "Bekræft",
    unboundPhotos: (count: number) =>
      count === 1 ? "1 foto uden trøje" : `${count} fotos uden trøje`,
    badgeAndNotes: "Badge og noter",
    optional: "Valgfrit",
    save: "Gem",
    saveAndNext: "Gem og næste",
    chooseSeasonToSave: "Vælg sæson for at gemme",
  },
  save: {
    failed: "Kunne ikke gemme trøjen",
    failedOffline: "Du er offline. Fotos er gemt på telefonen",
    missingPhoto: "Tilføj mindst ét foto.",
    missingSide: "Vælg en klub eller et landshold.",
    missingSeason: "Vælg en sæson.",
    missingType: "Vælg en type.",
    missingSize: "Vælg en størrelse.",
    missingCondition: "Vælg stand.",
  },
  saved: {
    title: "Gemt",
    countLine: (count: number) => `Trøje nr. ${count} i din samling`,
    next: "Tilføj næste trøje",
    sameSide: (side: string) => `Endnu en ${side}`,
    collection: "Se samlingen",
  },
  identity: {
    found: "Fundet af Vision",
    foundSide: "Vision fandt holdet",
    whichSeason: "Hvilken sæson?",
    otherSeason: "Anden",
    chooseSeason: "Vælg sæson",
    reading: "Vision læser trøjen",
    unsure: "Vision er ikke sikker",
    visionOff: "Vision er slået fra",
    unreached: "Du er offline",
    visionUsedUp: "Vision er brugt op denne måned",
    notFound: "Vision fandt ikke trøjen",
    emptyHeadline: "Vælg klub og sæson",
    seasonAndType: "Vælg sæson og type",
    open: "Ret",
    choose: "Vælg",
    useSuggestion: "Brug forslaget",
    chooseMyself: "Vælg selv",
    seasonChoice: (season: string, alternative: string) => `${season} eller ${alternative}`,
    openHint: "Åbner Data",
  },
  data: {
    title: "Data",
    chooseSide: "Vælg klub eller landshold",
    chooseSeason: "Vælg sæson",
    choosePlayer: "Vælg spiller",
    playerNumber: (number: string) => `Nr. ${number}`,
    optional: "Valgfrit",
    type: "Type",
    seasonsFailed: "Kunne ikke hente sæsoner.",
  },
  details: {
    title: "Trøjens detaljer",
    chooseSideAndSeason: "Vælg klub og sæson",
    notes: "Noter",
    notesPlaceholder: "Fx hvor du har den fra",
    size: "Størrelse",
  },
  badge: {
    title: "Badge",
    noBadge: "Ingen badge",
    none: "Ingen",
    loadFailed: "Kunne ikke hente badges.",
    chooseSeason: "Vælg en sæson for at se badges.",
  },
  photos: {
    stripLabel: "Fotos på denne trøje",
    add: "Tilføj foto",
    addTile: "Foto",
    capHelper: "Du kan højst have 10 fotos på én trøje.",
  },
  photoSlot: {
    add: "Tilføj foto",
    addEmptyLabel: "Tilføj foto, tom",
    emptyLabel: (role: string) => `${role}, tom`,
    selectedLabel: (role: string) => `${role}, valgt`,
    replaceHint: "Erstat foto",
    empty: "Tom",
  },
  lightbox: {
    imageLabel: (role: string) => `${role} foto`,
    changeRole: "Skift rolle",
    description: "Beskrivelse",
    descriptionPlaceholder: "f.eks. Vaskemærke",
    /** Quick descriptions offered under the field. */
    suggestions: ["Vaskemærke", "ID-kode", "Slitage"],
    replace: "Erstat",
    delete: "Slet",
  },
  jerseyTabs: {
    tabLabel: (position: number, photoCount: number) => `Trøje ${position}, ${photoCount} fotos`,
  },
  sandbox: {
    photoLabel: (position: number, total: number) => `Uredigeret foto ${position} af ${total}`,
    photoHint: (jersey: string) => `Tilføjer fotoet til ${jersey}.`,
    discardLabel: (position: number) => `Fjern foto ${position} fra sandkassen`,
    listLabel: (count: number) => `Uredigerede fotos, ${count} stk.`,
    uploadLabel: "Upload fotos",
    uploadHint: "Åbner vælger til fotos eller filer",
    upload: "Upload",
  },
};

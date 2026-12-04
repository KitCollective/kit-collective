import type { DetailPhotoRole } from "@kit/domain";

const conditionTitle = "Stand";

const closeUpSubjects: Record<DetailPhotoRole, string> = {
  signature: "signaturen",
  neck_label: "nakkemærket",
  badge: "badget",
};

export const jerseyDetail = {
  /** Words around the 1–10 condition scale. */
  condition: {
    title: conditionTitle,
    hint: "1 er slidt, 10 er som ny",
    /** Under the stars while nothing is chosen. */
    choose: "Vælg stand",
    /** The number under the stars. */
    outOfTen: (condition: number) => `${condition}/10`,
    /** One word under the stars, so the number reads as the jersey's state, not a review. */
    words: {
      worn: "Slidt",
      used: "Brugt",
      good: "God",
      veryGood: "Meget god",
      nearlyNew: "Næsten som ny",
      asNew: "Som ny",
    },
    /** Caption under the large number in a facts row. */
    ofTen: "Stand af 10",
    /** How a list or a one-line summary names it. */
    inList: (condition: number) => `stand ${condition}`,
    /** What a screen reader says for the value. */
    spoken: (condition: number) => `${condition} af 10`,
    /** What a screen reader says for the value on the stars. */
    spokenWithWord: (condition: number, word: string) =>
      `${condition} af 10, ${word.toLocaleLowerCase("da")}`,
    notChosen: "Ikke valgt",
    dismissSheet: "Luk stand",
  },
  page: {
    back: "Tilbage",
    more: "Mere",
    title: "Trøje",
    notFound: "Trøjen findes ikke",
    addingPhoto: "Tilføjer foto …",
    season: "Sæson",
    seasonAt: (club: string) => `Sæson hos ${club}`,
  },
  loadError: {
    title: "Vi kan ikke hente trøjen",
    body: "Den er der stadig. Prøv igen om lidt.",
    retry: "Prøv igen",
  },
  add: "Tilføj",
  signed: "Signeret",
  story: {
    title: "Historie",
    close: "Luk",
    save: "Gem",
    placeholder: "Hvor har du den fra?",
    quoted: (notes: string) => `”${notes}”`,
    changeHint: "Ændrer historien",
  },
  bidRow: {
    text: (count: number) => `${count} bud venter på svar`,
    action: "Se bud",
    labelWithTime: (text: string, time: string) => `${text}, seneste ${time}`,
    threadHint: "Åbner samtalen",
    inboxHint: "Åbner Indbakke for denne trøje",
  },
  player: {
    caption: "Spiller på ryggen",
    withNumber: (caption: string, name: string, number: number) =>
      `${caption}, ${name}, nummer ${number}`,
    changeHint: "Ændrer spiller",
  },
  header: {
    club: (title: string) => `Klub, ${title}`,
    changeClubHint: "Ændrer klub",
    season: (season: string) => `Sæson, ${season}`,
    changeSeasonHint: "Ændrer sæson",
    type: (type: string) => `Type, ${type}`,
    changeTypeHint: "Ændrer type",
  },
  facts: {
    size: "Størrelse",
    badge: "Badge",
    league: (league: string) => `Liga, ${league}`,
    changeHint: (fact: string) => `Ændrer ${fact}`,
  },
  closeUp: {
    subjects: closeUpSubjects,
    title: (subject: string) => `Nærbillede af ${subject}`,
  },
  photoLabel: (title: string, closeUp: string | null, position: number, total: number) =>
    `${title}, ${closeUp ? `${closeUp}, ` : ""}foto ${position} af ${total}`,
  addPhoto: "Tilføj foto",
  photoAddError: "Fotoet kunne ikke tilføjes. Prøv igen.",
  /** On the owner's jersey when Staff hid it (ADR-0074). Proposed text: Nicklas to approve. */
  hiddenByStaff: {
    title: "Skjult af KitCollective",
    message:
      "Andre samlere kan ikke se trøjen, uanset hvad du vælger under Synlighed. Skriv til os under Hjælp og kontakt, hvis du har spørgsmål.",
  },
  /** Jersey visibility: one choice in three steps (CONTEXT.md). */
  visibility: {
    label: "Synlighed",
    steps: {
      private: "Privat",
      visible: "Synlig",
      open_for_bids: "Åben for bud",
    },
    // The lines for Privat and Synlig are proposals (ticket 38); only Åben for bud is drawn.
    lines: {
      private: "Kun du kan se trøjen.",
      visible: "Andre kan se trøjen, men ikke byde på den.",
      open_for_bids: "Andre kan finde trøjen under Søg og sende dig et bud.",
    },
    stepLabel: (step: string) => `Synlighed, ${step}`,
    openedMessage: "Trøjen er åben for bud",
    // Proposal (ticket 38): the failed save is not drawn. Same words as Profil's failed change.
    saveFailed: "Kunne ikke gemme. Prøv igen.",
  },
  moreSheet: {
    title: "Mere",
    dismiss: "Luk",
    delete: "Slet trøjen",
  },
  deleteConfirm: {
    title: "Slet trøjen?",
    consequence:
      "Trøjen og dens fotos fjernes fra din samling. Åbne bud på den afvises, men samtalerne bliver liggende i din Indbakke.",
    confirm: "Slet trøjen",
    keep: "Behold",
    dismiss: "Luk",
  },
  clubChange: {
    title: "Skift klub?",
    keptHeading: "Beholdes",
    resetHeading: "Nulstilles",
    player: "Spiller",
    season: "Sæson",
    badge: "Badge",
    type: "Type",
    size: "Størrelse",
    condition: conditionTitle,
    keptSeason: (season: string) => `Sæson ${season}`,
    confirm: (club: string) => `Skift til ${club}`,
    keep: (title: string) => `Behold ${title}`,
    nothingReset: "intet",
    spoken: (title: string, kept: string, reset: string) =>
      `${title} Beholdes: ${kept}. Nulstilles: ${reset}.`,
  },
  editFailure: "Ændringen blev ikke gemt.",
  factSheet: {
    titles: {
      type: "Type",
      size: "Størrelse",
      condition: conditionTitle,
      badge: "Badge",
    },
    noBadge: "Ingen",
    spoken: (title: string, current: string) => `${title}, nuværende ${current}`,
    badgesError: "Kunne ikke hente badges.",
    noBadges: "Ingen badges for denne sæson.",
  },
  seasonSheet: {
    error: "Kunne ikke hente sæsoner.",
    empty: "Ingen sæsoner for denne klub.",
    current: (season: string) => `${season}, nuværende sæson`,
    jumpToDecade: "Spring til årti",
    decade: (decade: number) => `${decade}'erne`,
  },
  playerPicker: {
    title: "Vælg spiller",
    search: "Søg spiller eller nummer",
    empty: "Ingen spillere matcher.",
    remove: "Fjern spiller",
    row: (name: string, number: number) => `${name}, nummer ${number}`,
  },
};

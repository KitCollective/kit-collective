/** Danish text of Indstillinger and the pages under it. */
export const SETTINGS_COPY = {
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
  cookies: "Cookies",
  myData: "Mine data",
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
} as const;

export const LANGUAGE_NAMES = { da: "Dansk", en: "English", sv: "Svenska", no: "Norsk" } as const;
/** The languages offered. A stored older choice still shows its own name on the row. */
export const OFFERED_LANGUAGES = ["da", "en"] as const;

export const APPEARANCE_NAMES = { system: "System", light: "Lys", dark: "Mørk" } as const;

export const NOTIFICATION_COPY = {
  pushSection: "Push",
  pushEnabled: "Slå push til",
  pushHighPriority: "Høj prioritet",
  pushHighPriorityHelper: "Bud, beskeder og vigtige hændelser.",
  pushOther: "Andre notifikationer",
  pushOtherHelper: "Nyheder og mindre vigtige opdateringer.",
  mailSection: "E-mail",
  mailNews: "Nyheder",
  mailNewsHelper: "Nyheder og tips fra KitCollective.",
  mailHighPriority: "Høj prioritet",
  mailHighPriorityHelper: "Vigtige beskeder om din samling.",
} as const;

export const EMAIL_CHANGE_COPY = {
  screen: "Skift e-mail",
  title: "Din nye e-mail",
  current: (masked: string) => `Nu bruger du ${masked}.`,
  field: "Ny e-mail",
  send: "Send kode",
} as const;

export const BLOCKED_COPY = {
  emptyTitle: "Du har ikke blokeret nogen",
  emptyBody: "Du kan blokere en samler fra deres profil. Så dukker de op her.",
  lift: "Fjern blokering",
  liftTitle: (handle: string) => `Fjern blokeringen af ${handle}?`,
  liftSentence: (handle: string) => `${handle} kan igen se din samling og skrive til dig.`,
  liftFailed: "Kunne ikke fjerne blokeringen. Prøv igen.",
} as const;

export const PLUS_COPY = {
  screen: "KitCollective+",
  trial: "Gratis prøve",
  paid: "KitCollective+",
  lapsed: "Udløbet",
  trialEnds: (date: string) => `Slutter ${date}. Intet trækkes.`,
  renews: (date: string) => `Fornyes ${date}.`,
  ended: (date: string) => `Sluttede ${date}. Dine ønsker er gemt.`,
  wishesKept: "Dine ønsker er gemt.",
  wishes: "Ønsker",
  paused: "På pause",
  inactive: "Ikke aktiv",
  recognition: "Fotogenkendelse",
  unlimited: "Ubegrænset",
  limited: "Begrænset",
  choosePlan: "Vælg plan",
  manage: "Administrer abonnement",
  restore: "Gendan køb",
  restoreFailed: "Kunne ikke gendanne køb. Prøv igen.",
} as const;

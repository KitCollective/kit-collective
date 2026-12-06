import type { Copy } from "../index";

/** Settings and the pages under it. check-mobile-profile-settings-hub scans this whole file. */
export const settings: Copy["settings"] = {
  title: "Settings",
  account: "Account",
  email: "Email",
  loginWith: "Log in with",
  aboutYou: "About you",
  birthday: "Birthday",
  privateFact: "Optional. Not shown to others. Used only for statistics.",
  app: "App",
  notifications: "Notifications",
  language: "Language",
  appearance: "Appearance",
  privacy: "Privacy",
  privacyChoices: "Privacy choices",
  blocked: "Blocked collectors",
  dataConsent: "Data and consent",
  newJerseysPrivate: "New jerseys are private",
  exportCollection: "Download your collection",
  helpAndContact: "Help and contact",
  aboutKit: "About KitCollective",
  logOut: "Log out",
  deleteAccount: "Delete account",
  version: (version: string) => `Version ${version}`,
  cancel: "Cancel",
  logOutTitle: "Log out of KitCollective?",
  logOutSentence: "Your collection and favorites are saved.",
  logOutEverywhere: "Log out on all devices",
  logOutEverywhereFailed: "Couldn't log out on all devices. Try again.",
  deleteTitle: "Delete your account?",
  deleteFailed: "Couldn't delete the account. Try again.",
  /** `jerseyCount` is null when it could not be fetched. */
  deleteConsequence: (jerseyCount: number | null) => {
    const jerseys =
      jerseyCount === null || jerseyCount === 0
        ? "all your jerseys"
        : jerseyCount === 1
          ? "your jersey"
          : `all ${jerseyCount} jerseys`;
    return `Your profile and ${jerseys} are deleted permanently. This can't be undone.`;
  },
  deleteSubscription: (store: string) => `You cancel a subscription yourself in ${store}.`,
  googlePlay: "Google Play",
  appStore: "App Store",
  languageNames: { da: "Dansk", en: "English", sv: "Svenska", no: "Norsk" },
  appearanceNames: { system: "System", light: "Light", dark: "Dark" },
  /** Words of the page 20 boards "Notifications" and "Notifications · Push turned off". */
  notificationList: {
    push: "Push",
    mail: "Email",
    trade: "Deals",
    bids: "New bids and answers",
    messages: "Messages",
    wishes: "Wishes and favorites",
    wishMatches: "A wish turns up",
    favoriteOpened: "A favorite opens for bids",
    fromKit: "From KitCollective",
    news: "News and tips",
    alwaysTitle: "Always sent",
    always:
      "Login codes, changes to your account, removed jerseys and messages about your KitCollective+.",
    blockedTitle: "Push is turned off",
    blockedBody:
      "Your phone blocks notifications from KitCollective, so you won't be notified about new bids.",
    openSettings: "Open your phone's settings",
  },
  privacyScreen: {
    title: "Privacy choices",
    personalised: "Suggestions from your collection",
    personalisedHelper: "Search shows your clubs and the jerseys that fit them.",
    recentlySeen: "Remember what I have seen",
    recentlySeenHelper:
      "Recently seen jerseys show in Search. Turn it off and the list is deleted.",
    notifications: "Notifications and emails",
  },
  consent: {
    title: "Data and consent",
    section: "Consent",
    dataSection: "Your data",
    myData: "See my data",
    save: "Save my choices",
    loadFailed: "Couldn't load your consent.",
  },
  accountData: {
    title: "My data",
    jerseys: (count: number) =>
      count === 1 ? "jersey in the collection" : "jerseys in the collection",
    username: "Username",
    email: "Email",
    loadFailed: "Couldn't load your data.",
  },
  help: {
    title: "Help and contact",
    shortAnswers: "Short answers",
    notFound: "Didn't find the answer?",
    write: "Write to us",
    report: "Report a bug",
    bugSubject: "Bug in KitCollective",
    questions: {
      visible: {
        question: "Can others see all my jerseys?",
        answer:
          "No. A jersey you've set to Private can only be seen by you, and it can't get bids.",
      },
      bids: {
        question: "How do I stop getting bids?",
        answer: "Turn off Open for bids on the jersey, or set the jersey to Private.",
      },
      block: {
        question: "How do I block a collector?",
        answer:
          "Open one of the collector's jerseys or your conversation, tap More, and choose Block. You lift the block again under Blocked collectors in Settings.",
      },
      messages: {
        question: "Can KitCollective read my messages?",
        answer:
          "Only if a collector reports your conversation. Then someone at KitCollective can read that one conversation to handle the report. It takes a reason, and every read is recorded with their name. We do not read a conversation nobody has reported, unless the law requires it.",
      },
      subscription: {
        question: "Does the subscription stop if I delete my account?",
        answer: (store: string) => `No. You cancel a subscription yourself in ${store}.`,
      },
    },
  },
  about: {
    title: "About KitCollective",
    name: "KitCollective",
    tagline: "For you who collect football jerseys.",
    terms: "Terms",
    privacy: "Privacy policy",
    version: "Version",
  },
  exportScreen: {
    title: "Download your collection",
    heading: (count: number) => `${count === 1 ? "1 jersey" : `${count} jerseys`} in one list`,
    caption: "With photos, e.g. for your insurance.",
    format: "File type",
    pdf: "PDF",
    csv: "Spreadsheet",
    fetch: "Download list",
    failed: "Couldn't download the list. Try again.",
    more: (count: number) => (count === 1 ? "and 1 more jersey" : `and ${count} more jerseys`),
    size: (size: string) => `Size ${size}`,
    condition: (condition: number) => `Condition ${condition}`,
    emptyTitle: "No jerseys yet",
    emptyBody: "Once you've saved a jersey, you can download your collection here.",
  },
  emailChange: {
    screen: "Change email",
    title: "Your new email",
    current: (masked: string) => `You currently use ${masked}.`,
    field: "New email",
    send: "Send code",
    sendFailed: "Couldn't send the code",
    confirmFailed: "Couldn't confirm the code",
    problems: {
      invalid: "Enter a valid email address.",
      same: "That's already your email.",
      taken: "That email can't be used. Try another.",
      wrong: "The code doesn't match. Try again, or get a new one.",
      expired: "The code has expired. Tap Send a new code to get a new one.",
      failed: "Something went wrong. Try again.",
    },
  },
  blockedList: {
    emptyTitle: "You haven't blocked anyone",
    emptyBody: "You can block a collector from their profile. They then show up here.",
    lift: "Lift the block",
    liftTitle: (handle: string) => `Lift the block on ${handle}?`,
    liftSentence: (handle: string) => `${handle} can see your collection and write to you again.`,
    liftFailed: "Couldn't lift the block. Try again.",
  },
};

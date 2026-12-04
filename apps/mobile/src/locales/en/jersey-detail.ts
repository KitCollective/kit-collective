import type { DetailPhotoRole } from "@kit/domain";
import type { Copy } from "../index";

const conditionTitle = "Condition";

const closeUpSubjects: Record<DetailPhotoRole, string> = {
  signature: "the signature",
  neck_label: "the neck label",
  badge: "the badge",
};

export const jerseyDetail: Copy["jerseyDetail"] = {
  /** Words around the 1–10 condition scale. */
  condition: {
    title: conditionTitle,
    hint: "1 is worn out, 10 is as new",
    /** Under the stars while nothing is chosen. */
    choose: "Choose condition",
    /** The number under the stars. */
    outOfTen: (condition: number) => `${condition}/10`,
    /** One word under the stars, so the number reads as the jersey's state, not a review. */
    words: {
      worn: "Worn",
      used: "Used",
      good: "Good",
      veryGood: "Very good",
      nearlyNew: "Nearly new",
      asNew: "As new",
    },
    /** Caption under the large number in a facts row. */
    ofTen: "Condition out of 10",
    /** How a list or a one-line summary names it. */
    inList: (condition: number) => `condition ${condition}`,
    /** What a screen reader says for the value. */
    spoken: (condition: number) => `${condition} out of 10`,
    /** What a screen reader says for the value on the stars. */
    spokenWithWord: (condition: number, word: string) =>
      `${condition} out of 10, ${word.toLocaleLowerCase("en")}`,
    notChosen: "Not chosen",
    dismissSheet: "Close condition",
  },
  page: {
    back: "Back",
    more: "More",
    title: "Jersey",
    notFound: "The jersey doesn't exist",
    addingPhoto: "Adding photo …",
    season: "Season",
    seasonAt: (club: string) => `Season at ${club}`,
  },
  loadError: {
    title: "We can't load the jersey",
    body: "It's still there. Try again in a moment.",
    retry: "Try again",
  },
  add: "Add",
  signed: "Signed",
  story: {
    title: "Story",
    close: "Close",
    save: "Save",
    placeholder: "Where did you get it?",
    quoted: (notes: string) => `“${notes}”`,
    changeHint: "Changes the story",
  },
  bidRow: {
    text: (count: number) =>
      `${count} ${count === 1 ? "bid is" : "bids are"} waiting for an answer`,
    action: "See bids",
    labelWithTime: (text: string, time: string) => `${text}, latest ${time}`,
    threadHint: "Opens the conversation",
    inboxHint: "Opens the Inbox for this jersey",
  },
  player: {
    caption: "Player on the back",
    withNumber: (caption: string, name: string, number: number) =>
      `${caption}, ${name}, number ${number}`,
    changeHint: "Changes the player",
  },
  header: {
    club: (title: string) => `Club, ${title}`,
    changeClubHint: "Changes the club",
    season: (season: string) => `Season, ${season}`,
    changeSeasonHint: "Changes the season",
    type: (type: string) => `Type, ${type}`,
    changeTypeHint: "Changes the type",
  },
  facts: {
    size: "Size",
    badge: "Badge",
    league: (league: string) => `League, ${league}`,
    changeHint: (fact: string) => `Changes ${fact}`,
  },
  closeUp: {
    subjects: closeUpSubjects,
    title: (subject: string) => `Close-up of ${subject}`,
  },
  photoLabel: (title: string, closeUp: string | null, position: number, total: number) =>
    `${title}, ${closeUp ? `${closeUp}, ` : ""}photo ${position} of ${total}`,
  addPhoto: "Add a photo",
  photoAddError: "The photo couldn't be added. Try again.",
  /** On the owner's jersey when Staff hid it (ADR-0074). Proposed text: Nicklas to approve. */
  hiddenByStaff: {
    title: "Hidden by KitCollective",
    message:
      "Other collectors can't see this jersey, whatever you choose under Visibility. Write to us under Help and contact if you have questions.",
  },
  /** Jersey visibility: one choice in three steps (CONTEXT.md). */
  visibility: {
    label: "Visibility",
    steps: {
      private: "Private",
      visible: "Visible",
      open_for_bids: "Open for bids",
    },
    lines: {
      private: "Only you can see the jersey.",
      visible: "Others can see the jersey, but can't bid on it.",
      open_for_bids: "Others can find the jersey under Search and send you a bid.",
    },
    stepLabel: (step: string) => `Visibility, ${step}`,
    openedMessage: "The jersey is open for bids",
    saveFailed: "Couldn't save. Try again.",
  },
  moreSheet: {
    title: "More",
    dismiss: "Close",
    delete: "Delete the jersey",
  },
  deleteConfirm: {
    title: "Delete the jersey?",
    consequence:
      "The jersey and its photos are removed from your collection. Open bids on it are declined, but the conversations stay in your Inbox.",
    confirm: "Delete the jersey",
    keep: "Keep",
    dismiss: "Close",
  },
  clubChange: {
    title: "Change club?",
    keptHeading: "Kept",
    resetHeading: "Reset",
    player: "Player",
    season: "Season",
    badge: "Badge",
    type: "Type",
    size: "Size",
    condition: conditionTitle,
    keptSeason: (season: string) => `Season ${season}`,
    confirm: (club: string) => `Change to ${club}`,
    keep: (title: string) => `Keep ${title}`,
    nothingReset: "nothing",
    spoken: (title: string, kept: string, reset: string) =>
      `${title} Kept: ${kept}. Reset: ${reset}.`,
  },
  editFailure: "The change wasn't saved.",
  factSheet: {
    titles: {
      type: "Type",
      size: "Size",
      condition: conditionTitle,
      badge: "Badge",
    },
    noBadge: "None",
    spoken: (title: string, current: string) => `${title}, current ${current}`,
    badgesError: "Couldn't load badges.",
    noBadges: "No badges for this season.",
  },
  seasonSheet: {
    error: "Couldn't load seasons.",
    empty: "No seasons for this club.",
    current: (season: string) => `${season}, current season`,
    jumpToDecade: "Jump to decade",
    decade: (decade: number) => `${decade}s`,
  },
  playerPicker: {
    title: "Choose a player",
    search: "Search for a player or number",
    empty: "No players match.",
    remove: "Remove player",
    row: (name: string, number: number) => `${name}, number ${number}`,
  },
};

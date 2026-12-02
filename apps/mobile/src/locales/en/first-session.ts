import type { Copy } from "../index";

export const firstSession: Copy["firstSession"] = {
  welcome: {
    /** Set a line at a time: two lines of print in one text sit too far apart. */
    headlineLines: ["Hang up your", "collection"],
    body: "Take photos of your jerseys. We find the club and season.",
    start: "Get started",
    haveAccount: "I already have an account",
    /** Spoken name of a jersey on the rail. */
    exampleTile: (club: string, season: string, type: string) =>
      `Try with ${club} ${season}, ${type}`,
  },
  demo: {
    /** The made-up club of the bundled examples. */
    club: "Example FC",
    rows: {
      club: "Club",
      season: "Season",
      type: "Type",
    },
    exampleMark: "Example, not saved",
    exampleMarkWithTime: (time: string) => `Example, not saved. ${time}`,
    readInSeconds: (seconds: number) => `Read in ${seconds} sec.`,
    start: "Get started",
    another: "Try another jersey",
  },
  /** Source sheet over the welcome screen, opened by Get started. */
  source: {
    title: "Add a jersey",
    sentence: "Up to three photos become one jersey.",
    options: {
      camera: { title: "Take a photo", helper: "Photograph the jersey with the camera now." },
      library: { title: "Photo library", helper: "Choose photos from your photo library." },
      files: { title: "Files", helper: "Choose photos from Files." },
    },
    optionSpoken: (title: string, helper: string) => `${title}. ${helper}`,
    cancel: "Cancel",
  },
  analysing: {
    title: "Reading the jersey",
    caption: "We find the club, season and type.",
    fillSelf: "Fill in manually instead",
    /** Title and body of the analysing or failed state, read as one. */
    titleAndBody: (title: string, body: string) => `${title}. ${body}`,
  },
  /** Own photo only: Vision could not recognise the jersey. */
  visionFailed: {
    title: "Vision couldn't recognize the jersey",
    body: "Your photo is still here. Fill in manually, or try another photo.",
    fillSelf: "Fill in manually",
    tryAnother: "Try another photo",
  },
  /** One sheet for every way into an account. */
  door: {
    title: "Get started",
    emailLabel: "Email",
    emailPlaceholder: "you@example.com",
    submit: "Continue",
    close: "Close",
    divider: "or",
    emailInvalid: "Enter a valid email",
    terms: "By continuing, you accept the terms and the privacy policy.",
    providers: {
      google: "Google",
      facebook: "Facebook",
    },
    /** Bottom toast when a provider sign-in is cancelled or fails. */
    socialCancelled: (provider: string) => `${provider} login was cancelled`,
  },
  /** The email code step. */
  code: {
    title: (digits: number, email: string) => `Enter the ${digits} digits we sent to ${email}`,
    wrongEmail: "Wrong email?",
    back: "Back",
    resend: "Send again",
    resendIn: (clock: string) => `Send again in ${clock}`,
    resendExpired: "Send a new code",
    wrong: "The code doesn't match. Try again, or get a new one.",
    expired: "The code has expired. Tap Send a new code to get a new one.",
    /** Spoken label for the boxes, e.g. "Code, 3 of 6 digits". */
    progress: (filled: number, digits: number) => `Code, ${filled} of ${digits} digits`,
    requestFailed: "Couldn't send the code. Try again.",
    verifyFailed: "Couldn't check the code. Try again.",
  },
  cookies: {
    title: "Cookies",
    necessary: "Necessary",
    necessaryStatus: "Always active",
    analysis: "Analytics",
    analysisHelper: "Helps us improve the app.",
    marketing: "Marketing",
    marketingHelper: "Relevant offers and news.",
    actions: {
      accept: "Accept all",
      essential: "Only necessary",
    },
    confirm: "Confirm my choices",
    saveFailed: "Couldn't save your choice. Try again.",
    dismiss: "Close cookies",
  },
  jerseyDetails: {
    title: "Jersey details",
    intro: "Choose the club, season and details.",
    save: "Save",
    /** When more than one unsaved jersey remains in the dump. */
    saveAndNext: "Save and next",
    jerseyTab: (position: number) => `Jersey ${position}`,
    jersey: "Jersey",
    photos: "Photos",
    photoRequired: "At least one photo is required.",
    photosRecommended:
      "Four standard photos are recommended — extra photos under Other are optional.",
    suggestionLoading: "Loading suggestion",
    suggestion: (parts: string[]) => `Suggestion: ${parts.join(" · ")}`,
    useSuggestion: "Use",
    dismissSuggestion: "Close",
    upgradeSoon: "Upgrade (coming soon)",
    club: "Club",
    chooseClub: "Choose a club or national team",
    season: "Season",
    chooseSeason: "Choose a season",
    type: "Type",
    size: "Size",
    moreDetails: "More details",
    moreJerseys: "More jerseys in this upload",
    moreJerseysHint: "Lets you add more jerseys without choosing photos again",
    searchClub: "Search for a club or national team",
    searchFailed: "Couldn't search the catalog. Try again.",
    retry: "Try again",
    notes: "Notes",
    notesSessionOnly: "Notes are kept in this session. They aren't sent with Save yet.",
    notesPlaceholder: "Notes about the jersey",
  },
  /** Collection on first arrival, before any jersey is saved. */
  firstArrival: {
    slot: "Add your first jersey",
    note: "The example wasn't saved.",
  },
  /** Collection after the first Save. */
  resultCollection: {
    budCaption: "Bids can land in the Inbox in the background.",
  },
};

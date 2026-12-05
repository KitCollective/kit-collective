import type { CaptureSource } from "@/capture/captureSourceFlow";
import type { Copy } from "../index";

const photos = (count: number) => (count === 1 ? "1 photo" : `${count} photos`);
const jerseys = (count: number) => (count === 1 ? "1 jersey" : `${count} jerseys`);
/** Two to twelve are written out, as in running English text. */
const numberWords = [
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
];
const jerseyNumber = (position: number) => `Jersey ${position}`;
const photosWithoutJersey = (count: number) => `${photos(count)} without a jersey`;

const sources: Record<CaptureSource, { title: string; helper: string }> = {
  camera: { title: "Take photos", helper: "Camera" },
  gallery: { title: "Choose photos", helper: "Photos or files" },
};

export const capture: Copy["capture"] = {
  common: {
    close: "Close",
    back: "Back",
    cancel: "Cancel",
    save: "Save",
    addJersey: "Add a jersey",
    jerseyNumber,
    photoCount: photos,
    photosWithoutJersey,
  },
  source: {
    title: "Add a jersey",
    options: sources,
    optionLabel: (title: string, helper: string) => `${title}. ${helper}`,
  },
  chooser: {
    label: "Vision",
    helper: "Reads the jersey and fills in for you.",
    helperUpgrade: "Get more with KitCollective+",
    captionOn: "One jersey or a whole pile. Vision sorts them.",
    captionOff: "One jersey or a whole pile. You sort them yourself.",
    exhaustedNoDate: "Used up this month",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    renewalDate: (day: number, month: string) => `${month} ${day}`,
    quotaLine: (remaining: number, cap: number) => `${remaining} of ${cap} left this month`,
    exhaustedUntil: (date: string) => `Used up · renews ${date}`,
  },
  camera: {
    guide: "Get the whole jersey in the frame, ideally in daylight",
    count: (taken: number, max: number) => `${taken} of ${max}`,
    shutter: "Take photo",
    shutterHint: "Takes a photo for this jersey",
    proceed: "Continue",
    gallery: "Choose from gallery",
  },
  cameraDenied: {
    /** One printed line per entry. */
    title: ["The camera", "is turned off"],
    body: "Turn the camera on in Settings, or choose photos you already have.",
    openSettings: "Open Settings",
    gallery: "Choose from gallery",
  },
  uploadSource: {
    photos: "Photos",
    files: "Files",
    title: "Upload files",
    message: "Choose where to get the photos from.",
    gallery: "Gallery",
  },
  loading: {
    picking: "Opening your photos …",
    building: "Preparing the jersey …",
  },
  pick: {
    tabToday: "Today",
    tabRecent: "Recent",
    tabAlbums: "Albums",
    camera: "Camera",
    title: "Choose",
    body: "Fronts, backs and labels. The order doesn't matter.",
    allAlbums: "All albums",
    noAlbums: "No albums",
    count: (count: number) => photos(count),
    pickAll: "Select all",
    unpickAll: "Deselect all",
    noPhotosToday: "No photos from today",
    photoLabel: (position: number, total: number) => `Photo ${position} of ${total}`,
    failed: (count: number) =>
      count === 1
        ? "1 photo couldn't be loaded and was deselected"
        : `${count} photos couldn't be loaded and were deselected`,
    choose: "Choose photos",
    sort: (count: number) => `Sort ${photos(count)}`,
    use: (count: number) => `Use ${photos(count)}`,
  },
  offline: {
    title: (count: number) => (count === 1 ? "1 photo is saved" : `${count} photos are saved`),
    body: "You're offline. The photos stay on your phone, and Vision can read them when you're back online.",
    retry: "Try Vision again",
    manual: "Fill in manually",
  },
  prepare: {
    title: (count: number) => `Getting ${photos(count)} ready`,
    progressLabel: "Getting photos ready",
    caption: "Photos are made smaller and sent to Vision",
    answerMeanwhile: "You can answer the condition meanwhile",
  },
  stage: {
    /** The add flow header's back while Vision works on: leaving does not stop it. */
    continueInBackground: "Continue in background",
    /** Back once every photo is up: the server works on and sends one push when it is done. */
    leaveWithNotice: "Leave – we'll let you know",
    /** While photos still go up, back is "Close": leaving would stop them. */
    uploadFirst: "Stay until every photo is sent",
    /** Asked before leaving when push is off. */
    leaveSheet: {
      title: "Turn on notifications, and we'll tell you when your jerseys are ready",
      blocked: "Notifications are turned off in the phone's settings.",
      turnOn: "Turn on notifications",
      stay: "Stay here",
    },
    /** Beat 1: the picked photos fly onto the pile. */
    picked: (count: number) => `${photos(count)} picked`,
    inPile: (placed: number, total: number) => `${placed} of ${total} in the pile`,
    /** Beat 3: one line after 5 s of grouping. */
    waitLine: "Looking at collars and sponsors…",
    sizeQuestion: "What size are most of them?",
  },
  /** Beat 4 of the add flow's stage: the stacks became rows, and Vision reads them. */
  rows: {
    readingTitle: "Reading your jerseys",
    /** While jerseys are still found or read: "12 of 34 jerseys read". */
    readArriving: (read: number, total: number) => `${read} of ${jerseys(total)} read`,
    readCounter: (read: number, total: number, sides: number) =>
      `${read} of ${total} · ${sides} ${sides === 1 ? "team" : "teams"}`,
    whichSeason: (side: string) => `${side} · which season?`,
    whichType: (side: string) => `${side} · which kit?`,
    chooseSideMeta: (count: number) => `${photos(count)} · choose team`,
    otherSeason: "Other",
    sizeAndCondition: "Size and condition",
    looseCaption: (count: number) =>
      count === 1 ? "Vision could not place it" : "Vision could not place them",
    noneReady: "No jerseys are ready yet",
  },
  finale: {
    hangingTitle: "Hanging your jerseys",
    saving: (count: number) => `Saving ${jerseys(count)}…`,
    hungTitle: (count: number) => (count > 0 ? `${jerseys(count)} hung up` : "No jerseys got up"),
    inCollection: (count: number) => `${count} in your collection`,
    missing: (count: number) => `${count} to finish`,
    failed: (count: number) => `${count} did not get up`,
    bigCaption: (sides: number) => `hung up · ${sides} ${sides === 1 ? "team" : "teams"}`,
    oldest: "Oldest jersey",
    playerPrint: "With a player print",
    seeJerseys: "See the jerseys",
    finishRest: (count: number) => `${count} to finish · finish them`,
    retryFailed: (count: number) => `${count} did not get up · Try again`,
    progressLabel: "Hanging jerseys",
  },
  sorting: {
    byHand: "Sort manually instead",
    byHandShort: "Sort by hand",
    conditionQuestion: "What condition are most of them in?",
    progressLabel: "Sorting photos",
    found: (count: number) => `${jerseys(count)} found`,
    readingJersey: "Reading the jersey",
    findingSeason: "Finding the season",
    findingTitle: "Finding your jerseys",
    leafing: (count: number) => `Leafing through ${photos(count)}`,
    photosLeft: (count: number) => `${photos(count)} left`,
    allSorted: (count: number) => `All ${photos(count)} sorted`,
    unknownJersey: "Unknown jersey",
    chooseSide: "Choose team",
    chooseSeason: "Choose season",
    counter: (placed: number, total: number) => `${placed} of ${total}`,
    skip: "Skip",
    done: "Done",
    canClose: "You can close the app. We'll let you know when the piles are ready.",
    askForNotice: "Notify me when ready",
  },
  overview: {
    statusCheck: "Check",
    statusIncomplete: "Size and condition",
    statusSaved: "Saved",
    titleSaved: (count: number) => `${photos(count)} saved`,
    visionNoAnswer: "Vision didn't answer",
    sort: "Sort",
    uploadFailedTitle: (count: number) => `${photos(count)} not uploaded`,
    uploadFailedCaption: "They're still on your phone",
    uploadRetry: "Try again",
    retryVision: "Try Vision again",
    sortYourself: "Sort manually",
    seeCollection: "See the collection",
  },
  bulk: {
    title: jerseys,
    fixPiles: "Move photos",
    asking: (count: number, missing: "piles" | "side" | "season" | "type" | null) =>
      `${jerseys(count)} ${count === 1 ? "needs" : "need"} ${
        {
          piles: "an answer",
          side: "a club",
          season: "a season",
          type: "a type",
          none: "an answer",
        }[missing ?? "none"]
      }`,
    checkNow: "Check",
    reading: (count: number) => `Vision is reading ${jerseys(count)}`,
    hung: (count: number) => `${jerseys(count)} added to the rack`,
    seasonUnknown: "Season ?",
    pill: {
      piles: "Check pile",
      side: "Check club",
      season: "Check season",
      type: "Check type",
    },
    sameForAll: (count: number) => (count > 0 ? `Same for all ${count}` : "Same for all"),
    sharedSummary: (size: string | null, condition: number | null) =>
      size === null && condition === null
        ? "Choose size and condition"
        : [size ? `Size ${size}` : null, condition === null ? null : `Condition ${condition}`]
            .filter(Boolean)
            .join(" · "),
    sharedOpen: "Show size and condition for all",
    sharedClose: "Hide size and condition",
    tapHint: "Tap a jersey to fix it",
    hang: (count: number) =>
      count > 0 ? `Add ${jerseys(count)} to the rack` : "Add jerseys to the rack",
  },
  /** Board Bulk 6: jerseys added to the rack. */
  hungUp: {
    titleLines: (count: number) => [
      count === 1 ? "One new jersey" : `${numberWords[count - 2] ?? count} new jerseys`,
      "on the rack",
    ],
    total: (count: number) => `You now have ${jerseys(count)}.`,
    seeCollection: "See the collection",
    more: "Take more",
    rest: "Continue with the rest",
    undo: "Undo adding to the rack",
    undoFailed: "Couldn't undo",
    railLabel: (count: number) => `${jerseys(count)} on the rack`,
  },
  /** Board 15: upload failed. */
  uploadFailed: {
    title: (count: number) => `${photos(count)} didn't make it`,
    offline: "The connection dropped.",
    refused: "It couldn't be saved.",
    restSaved: (count: number) =>
      count === 1 ? "The other photo is saved." : `The other ${count} are saved.`,
    retry: (count: number) => (count === 1 ? "Try again" : `Try the ${count} again`),
    continueWith: (count: number) => `Continue with ${count}`,
    back: "Back to the jerseys",
    retryPhotoLabel: (jersey: number, position: number, total: number) =>
      `Try jersey ${jersey} again, photo ${position} of ${total}`,
  },
  seasonCheck: {
    question: "Which season is it from?",
    skip: "Skip",
    other: "Another season",
    choose: "Choose season",
    unknown: "Don't know",
    choices: "Season",
    photoLabel: (position: number, total: number) => `Photo ${position} of ${total}`,
    failed: "Couldn't load seasons.",
    retry: "Try again",
  },
  piles: {
    title: "Fix piles",
    help: "Tap a photo, then tap where it belongs.",
    undo: "Undo",
    moveHere: "Move here",
    newJersey: "+ Make a new jersey",
    done: "Done",
    photoLabel: (position: number, pile: string) => `Photo ${position}, ${pile}`,
  },
  parked: {
    today: "From today",
    yesterday: "From yesterday",
    daysAgo: (days: number) => `From ${days} days ago`,
    loosePhotos: (count: number) => (count === 1 ? "1 loose photo" : `${count} loose photos`),
    missingTitle: (count: number) => `${jerseys(count)} to go`,
    continue: "Continue",
  },
  unassigned: {
    title: "Photos without a jersey",
    caption: "Choose the ones that belong together",
    photoLabel: (position: number) => `Photo ${position}`,
    photoSelectedLabel: (position: number, badge: number) =>
      `Photo ${position}, selected as number ${badge}`,
    newJersey: "New jersey",
    newJerseyOf: (count: number) => `New jersey from ${photos(count)}`,
    addToJersey: "Add to a jersey",
    discard: "Delete",
    selected: (count: number) => `${photos(count)} selected`,
    deleteTitle: (count: number) => `Delete ${photos(count)}?`,
    deleteConsequence: "The photos are removed from this session. This can't be undone.",
    deleteConfirm: "Delete",
    full: "Full",
  },
  confirm: {
    title: "Confirm",
    unboundPhotos: (count: number) =>
      count === 1 ? "1 photo without a jersey" : `${count} photos without a jersey`,
    badgeAndNotes: "Badge and notes",
    optional: "Optional",
    save: "Save",
    saveAndNext: "Save and next",
    chooseSeasonToSave: "Choose a season to save",
  },
  save: {
    failed: "Couldn't save the jersey",
    failedOffline: "You're offline. The photos are saved on your phone",
    missingPhoto: "Add at least one photo.",
    missingSide: "Choose a club or national team.",
    missingSeason: "Choose a season.",
    missingType: "Choose a type.",
    missingSize: "Choose a size.",
    missingCondition: "Choose a condition.",
  },
  saved: {
    title: "Saved",
    countLine: (count: number) => `Jersey no. ${count} in your collection`,
    next: "Add the next jersey",
    sameSide: (side: string) => `Another ${side}`,
    collection: "See the collection",
  },
  identity: {
    found: "Found by Vision",
    foundSide: "Vision found the team",
    whichSeason: "Which season?",
    otherSeason: "Other",
    chooseSeason: "Choose season",
    reading: "Vision is reading the jersey",
    unsure: "Vision isn't sure",
    visionOff: "Vision is turned off",
    unreached: "You're offline",
    visionUsedUp: "Vision is used up this month",
    notFound: "Vision didn't find the jersey",
    emptyHeadline: "Choose a club and season",
    seasonAndType: "Choose a season and type",
    open: "Fix",
    choose: "Choose",
    useSuggestion: "Use the suggestion",
    chooseMyself: "Choose myself",
    seasonChoice: (season: string, alternative: string) => `${season} or ${alternative}`,
    openHint: "Opens Data",
  },
  data: {
    title: "Data",
    chooseSide: "Choose a club or national team",
    chooseSeason: "Choose a season",
    choosePlayer: "Choose a player",
    playerNumber: (number: string) => `No. ${number}`,
    optional: "Optional",
    type: "Type",
    seasonsFailed: "Couldn't load seasons.",
  },
  details: {
    title: "Jersey details",
    chooseSideAndSeason: "Choose a club and season",
    notes: "Notes",
    notesPlaceholder: "E.g. where you got it",
    size: "Size",
  },
  badge: {
    title: "Badge",
    noBadge: "No badge",
    none: "None",
    loadFailed: "Couldn't load badges.",
    chooseSeason: "Choose a season to see badges.",
  },
  photos: {
    stripLabel: "Photos on this jersey",
    add: "Add a photo",
    addTile: "Photo",
    capHelper: "You can have at most 10 photos on one jersey.",
  },
  photoSlot: {
    add: "Add a photo",
    addEmptyLabel: "Add a photo, empty",
    emptyLabel: (role: string) => `${role}, empty`,
    selectedLabel: (role: string) => `${role}, selected`,
    replaceHint: "Replace photo",
    empty: "Empty",
  },
  lightbox: {
    imageLabel: (role: string) => `${role} photo`,
    changeRole: "Change role",
    description: "Description",
    descriptionPlaceholder: "e.g. Care label",
    /** Quick descriptions offered under the field. */
    suggestions: ["Care label", "ID code", "Wear"],
    replace: "Replace",
    delete: "Delete",
  },
  jerseyTabs: {
    tabLabel: (position: number, photoCount: number) =>
      `Jersey ${position}, ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`,
  },
  sandbox: {
    photoLabel: (position: number, total: number) => `Unsorted photo ${position} of ${total}`,
    photoHint: (jersey: string) => `Adds the photo to ${jersey}.`,
    discardLabel: (position: number) => `Remove photo ${position} from the sandbox`,
    listLabel: (count: number) => `Unsorted photos, ${count}`,
    uploadLabel: "Upload photos",
    uploadHint: "Opens the picker for photos or files",
    upload: "Upload",
  },
};

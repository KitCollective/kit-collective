import type { CollectionDiscoverCatalogDrill } from "@kit/api-contract";
import type { Copy } from "../index";

const jerseyCount = (count: number) => (count === 1 ? "1 jersey" : `${count} jerseys`);

const drillFallbackTitles: Record<CollectionDiscoverCatalogDrill["kind"], string> = {
  club: "Club",
  national_team: "National team",
  player: "Player",
  kit: "Kit",
};

export const search: Copy["search"] = {
  title: "Search",
  placeholder: "Club, player or season",
  back: "Back",
  clear: "Clear search",
  openForBid: "Open for bids",
  recentlySeen: "Recently seen",
  seeAll: "See all",
  collectors: "Collectors",
  jerseys: "Jerseys",
  loading: "Loading Search",
  retry: "Try again",
  offlineTitle: "You're offline",
  offlineBody: "Search needs a connection.",
  errorTitle: "Search couldn't be loaded",
  emptyTitle: "No jerseys to browse",
  emptyBody: "When other collectors save visible jerseys, they show up here.",
  noResultsTitle: "No results",
  noResultsBody: "Try another club, national team, kit, player or collector name.",
  noOpenForBidTitle: "No jerseys open for bids",
  noOpenForBidBody: "When other collectors open a jersey for bids, it shows up here.",
  notFoundTitle: "Not found",
  jerseyCount,
  teams: {
    mine: "Your teams",
    popular: "Clubs and national teams",
  },
  collectorCounts: (jerseys: number, openForBid: number) =>
    `${jerseyCount(jerseys)} · ${openForBid} open for bids`,
  hitKinds: {
    club: "Club",
    nationalTeam: "National team",
    player: "Player",
    kit: "Kit",
    collector: "Collector",
  },
  drill: {
    fallbackTitles: drillFallbackTitles,
    failedTitle: "The page couldn't be loaded",
    notFoundBody: "This catalog page doesn't exist.",
    noJerseysTitle: "No jerseys",
    noJerseysBody: "No visible jerseys match this catalog page.",
  },
  wishOffer: {
    title: "None open for bids",
    action: "Wish for this one",
    owners: (owners: number) =>
      owners === 0
        ? "No collectors have it yet."
        : `${owners} ${owners === 1 ? "collector has" : "collectors have"} it.`,
  },
  side: {
    allSeasons: "All",
    countLine: (jerseys: number, openForBid: number) => {
      const open = openForBid === 0 ? "none open for bids" : `${openForBid} open for bids`;
      return `${jerseyCount(jerseys)}, ${open}`;
    },
    openForBid: "Open for bids",
    wishTitle: "Wish for a jersey",
    wishCaption: "Get a heads-up when it turns up",
  },
  collectorTabs: {
    all: (count: number) => `All ${count}`,
    openForBid: (count: number) => `Open for bids ${count}`,
  },
  moderation: {
    failure: "The action couldn't be completed.",
    done: "The action is done.",
    ok: "OK",
    more: "More",
    close: "Close",
    cancel: "Cancel",
    report: "Report",
    block: (handle: string) => `Block ${handle}`,
    reportConfirm: {
      title: (handle: string) => `Report ${handle}?`,
      consequence: "KitCollective will be notified.",
      confirmLabel: "Report",
    },
    blockConfirm: {
      title: (handle: string) => `Block ${handle}?`,
      consequence: "You'll no longer see each other's jerseys, and your conversation is hidden.",
      confirmLabel: "Block",
    },
  },
  jersey: {
    failedTitle: "The jersey couldn't be loaded",
    notFoundBody: "The jersey doesn't exist",
    favoriteAlertTitle: "Favorite",
    favoriteFailed: "The favorite couldn't be updated.",
    saveFavorite: "Save favorite",
    removeFavorite: "Remove favorite",
    more: "More",
    photoLabel: (title: string, position: number, total: number) =>
      `${title}, photo ${position} of ${total}`,
    photoCountLabel: (position: number, total: number) => `Photo ${position} of ${total}`,
    photoCount: (position: number, total: number) => `${position} of ${total}`,
    sizeCaption: "Size",
    badgeCaption: "Badge",
    ownerLabel: (handle: string, caption: string) => `Owner, ${handle}, ${caption}`,
  },
  peer: {
    moreActions: "More actions",
    failedTitle: "The profile couldn't be loaded",
    notFoundBody: "The profile doesn't exist.",
    writeMessage: "Write a message",
    noJerseysTitle: "No jerseys yet",
    noOpenForBidBody: "This collector has no jerseys open for bids.",
    noVisibleBody: "This collector has no visible jerseys.",
  },
  bid: {
    send: "Send bid",
    sendAmount: (amount: number) => `Send a bid of DKK ${amount}`,
    yourBid: "Your bid",
    awaitingReply: "Awaiting answer",
    amount: (amountDkk: number) => `DKK ${amountDkk}`,
    unit: "DKK",
    sentTo: (handle: string) => `Your bid has been sent to ${handle}`,
    from: (handle: string) => `From ${handle}`,
    size: (size: string) => `size ${size}`,
    delivery: (handle: string) => `${handle} gets your bid in the Inbox. It isn't a purchase.`,
    failedStillOpen: "The bid couldn't be sent. Check that the jersey is still open for bids.",
    failed: "The bid couldn't be sent.",
    keyboardDone: "Done",
    chip: (step: number) => (step < 0 ? `− ${-step}` : `+ ${step}`),
    chipName: (step: number) => (step < 0 ? `Subtract DKK ${-step}` : `Add DKK ${step}`),
    noteEmpty: "Write a note for the bid",
    noteEdit: "Edit",
    noteEditName: "Edit the bid note",
    noteTitle: "Bid note",
    notePlaceholder: "E.g. when you can pick the jersey up",
    noteSave: "Save",
    noteClose: "Close",
  },
};

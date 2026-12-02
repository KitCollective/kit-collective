import type { Copy } from "../index";

const jerseyCount = (count: number) => (count === 1 ? "1 jersey" : `${count} jerseys`);

/** The jersey a bid is on, as it follows the Collector's Handle in a spoken name. */
const onJersey = (jersey: string | null) => (jersey ? ` on ${jersey}` : "");

/** The amount as it follows "the bid" in a system line. */
const ofAmount = (amount: number | null) => (amount ? ` of DKK ${amount}` : "");

export const inbox: Copy["inbox"] = {
  title: "Inbox",
  loading: "Loading your inbox",
  sections: {
    waiting: "Waiting for your answer",
    conversations: "Conversations",
  },
  empty: {
    title: "No conversations yet",
    body: "A conversation starts with a bid or a message.",
    find: "Find jerseys",
    openForBid: "Open for bids",
  },
  pickConversation: {
    title: "Choose a conversation",
    body: "Threads appear here when you choose one from the list.",
  },
  jerseyBids: {
    title: "Bids",
    back: "Back",
    loadFailed: "The bids couldn't be loaded.",
    yours: "Your jersey",
    heading: (count: number) =>
      `${count} ${count === 1 ? "bid is" : "bids are"} waiting for your answer`,
  },
  amount: (amount: number | string) => `DKK ${amount}`,
  row: {
    newMessage: "New message",
    image: "Photo",
    unread: "unread",
    /** "Arsenal 11/12, home": club, season and type of a jersey with waiting bids. */
    jerseyLine: (club: string, season: string, type: string) =>
      `${club} ${season}, ${type.toLowerCase()}`,
    jerseyBidsCaption: (count: number, handle: string) =>
      count === 1 ? `1 bid from ${handle}` : `${count} bids, highest from ${handle}`,
    jerseyBidsName: (jersey: string, count: number, amount: string, handle: string) =>
      count === 1
        ? `${jersey}, 1 bid of ${amount} from ${handle}`
        : `${jersey}, ${count} bids, highest ${amount} from ${handle}`,
    bidName: (handle: string, amount: string, time: string) =>
      `Bid from ${handle}, ${amount}, ${time}`,
    outgoingPending: (amount: string) => `Your bid of ${amount} · Awaiting answer`,
    outgoingAccepted: (amount: string) => `Bid accepted · ${amount}`,
    outgoingDeclined: (amount: string) => `Bid declined · ${amount}`,
    incomingPending: (amount: string) => `Bid of ${amount} · Awaiting your answer`,
    incomingAccepted: (amount: string) => `You accepted the bid · ${amount}`,
    incomingDeclined: (amount: string) => `You declined the bid · ${amount}`,
  },
  /** How long ago, as short as a row has room for. */
  age: {
    minutes: (count: number) => `${count} min`,
    hours: (count: number) => `${count} h`,
    days: (count: number) => `${count} d`,
  },
  photoOf: (handle: string) => `Photo of ${handle}`,
  chrome: {
    back: "Back",
    more: "More",
  },
  conversation: {
    loadFailed: "The conversation couldn't be loaded.",
    notFound: "The conversation doesn't exist",
    sendFailure: "The message couldn't be sent.",
    bidAnswerFailure: "The bid couldn't be updated.",
  },
  thread: {
    today: "Today",
    yesterday: "Yesterday",
    jerseyUnavailable: "The jersey is no longer available",
    jerseyGone: "The jersey has gone to another collector.",
    referenceCaption: "About the jersey",
    referenceDismiss: "Remove the jersey",
    writeTo: (handle: string) => `Write to ${handle}`,
    acceptedByYou: (amount: number | null, handle: string) =>
      `You accepted the bid${ofAmount(amount)}. Agree on payment and delivery with ${handle} here in the thread.`,
    acceptedByPeer: (handle: string, amount: number | null) =>
      `${handle} accepted your bid${ofAmount(amount)}. Agree on payment and delivery with ${handle} here in the thread.`,
  },
  bubble: {
    image: "Photo",
    message: "Message",
    sent: (name: string, time: string) => `${name}, ${time}, sent`,
    received: (name: string, time: string) => `${name}, ${time}, received`,
  },
  bidCard: {
    accept: "Accept",
    decline: "Decline",
    sendNewBid: "Send a new bid",
    pending: "Awaiting answer",
    accepted: "Accepted",
    declined: "Declined",
    youBid: "You bid",
    bidsOnYours: (handle: string) => `${handle} is bidding on your jersey`,
    youBidTo: (who: string, handle: string) => `${who} to ${handle}`,
    noteName: (note: string) => `Note: ${note}`,
    acceptName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Accept bid from ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    declineName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Decline bid from ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    sendNewBidName: (handle: string, jersey: string | null, amount: string, status: string) =>
      `Send a new bid to ${handle}${onJersey(jersey)}, ${amount}, ${status}`,
    openJersey: (title: string, meta: string) => `Open the jersey ${title}, ${meta}`,
  },
  composer: {
    closeReply: "Close reply",
    addImage: "Add a photo",
    label: "Message",
    placeholder: "Write a message",
    send: "Send",
    imageReady: "Photo ready to send",
  },
  more: {
    title: "More",
    close: "Close",
    cancel: "Cancel",
    jerseyCount,
    seeProfile: "See profile",
    report: "Report",
    block: (handle: string) => `Block ${handle}`,
    delete: "Delete conversation",
    caption:
      "Blocking hides the conversation for both of you. Delete conversation removes it only for you — the other person can still see the thread.",
    failure: "Something went wrong. Try again.",
    reported: "The conversation has been reported",
    blockConfirm: {
      title: (handle: string) => `Block ${handle}?`,
      consequence: (handle: string) => `The conversation with ${handle} is hidden for both of you.`,
      confirm: "Block",
    },
    deleteConfirm: {
      title: "Delete the conversation?",
      consequence: (handle: string) =>
        `The conversation is removed only for you. ${handle} can still see the thread.`,
      confirm: "Delete conversation",
    },
  },
};

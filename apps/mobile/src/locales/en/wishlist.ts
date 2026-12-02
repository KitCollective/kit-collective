import type { WishlistSheetMode } from "@/components/wishlist-sheet-logic";
import type { Copy } from "../index";

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const sheetTitles: Record<WishlistSheetMode, string> = {
  list: "Wishes",
  create: "New wish",
  edit: "Edit wish",
};

export const wishlist: Copy["wishlist"] = {
  sheetTitles,
  save: "Save wish",
  add: "Add a wish",
  emptyTitle: "No wishes yet",
  emptyAction: "New wish",
  loading: "Loading your wishes",
  close: "Close",
  more: { name: "More", editLabel: "Edit", deleteLabel: "Delete" },
  list: {
    lapsedCard: {
      title: "Plus has expired",
      body: "You won't be notified about new jerseys.",
      buttonLabel: "Continue",
    },
    searchingHeading: "Still looking",
    bid: "Send a bid",
    openSeason: "All seasons",
    openSize: "All sizes",
    size: (size: string) => `Size ${size}`,
    newMatches: (count: number) => (count === 1 ? "1 new match" : `${count} new matches`),
    newBadge: (count: number) => (count === 1 ? "1 new" : `${count} new`),
    today: "today",
    yesterday: "yesterday",
    daysAgo: (days: number) => `${days} days ago`,
    onDate: (day: number, monthIndex: number) => `on ${months[monthIndex]} ${day}`,
    foundLine: (when: string, handle: string) => `Turned up ${when} at ${handle}`,
    matchLabel: (title: string, detail: string, handle: string) =>
      `${title}, ${detail}, from @${handle}`,
  },
  deleteConfirm: {
    title: "Delete the wish?",
    consequence: (subject: string) => `You'll no longer be notified about ${subject}.`,
    confirmLabel: "Delete wish",
    cancelLabel: "Cancel",
  },
  form: {
    back: "Back",
    type: "Type",
    size: "Size",
    side: "Club or national team",
    choose: "Choose",
    season: "Season",
    openSeason: "All seasons",
    any: "Any",
    matches: (count: number) => {
      if (count === 0) {
        return "No matches right now";
      }
      return count === 1 ? "1 jersey matches right now" : `${count} jerseys match right now`;
    },
  },
  sell: {
    header: "Wishes",
    title: "Get a heads-up when the jersey turns up",
    body: "We'll tell you when a collector opens it for bids.",
    exampleLabel: (title: string, newLabel: string) => `Example of a wish, ${title}, ${newLabel}`,
    exampleTitle: "Arsenal, home",
    exampleDetail: "Size M",
    exampleNew: "2 new",
    exampleCaption: "Example",
  },
};

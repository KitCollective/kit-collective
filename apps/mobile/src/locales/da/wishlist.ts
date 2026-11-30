import type { WishlistSheetMode } from "@/components/wishlist-sheet-logic";

const months = [
  "januar",
  "februar",
  "marts",
  "april",
  "maj",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "december",
];

const sheetTitles: Record<WishlistSheetMode, string> = {
  list: "Ønsker",
  create: "Nyt ønske",
  edit: "Rediger ønske",
};

export const wishlist = {
  sheetTitles,
  save: "Gem ønske",
  add: "Tilføj ønske",
  emptyTitle: "Ingen ønsker endnu",
  emptyAction: "Nyt ønske",
  loading: "Henter dine ønsker",
  close: "Luk",
  more: { name: "Mere", editLabel: "Rediger", deleteLabel: "Slet" },
  list: {
    lapsedCard: {
      title: "Plus er udløbet",
      body: "Du får ikke besked om nye trøjer.",
      buttonLabel: "Fortsæt",
    },
    searchingHeading: "Leder stadig",
    bid: "Send bud",
    openSeason: "Alle sæsoner",
    openSize: "Alle størrelser",
    size: (size: string) => `Størrelse ${size}`,
    newMatches: (count: number) => (count === 1 ? "1 ny match" : `${count} nye matches`),
    newBadge: (count: number) => (count === 1 ? "1 ny" : `${count} nye`),
    today: "i dag",
    yesterday: "i går",
    daysAgo: (days: number) => `for ${days} dage siden`,
    onDate: (day: number, monthIndex: number) => `den ${day}. ${months[monthIndex]}`,
    foundLine: (when: string, handle: string) => `Dukkede op ${when} hos ${handle}`,
    matchLabel: (title: string, detail: string, handle: string) =>
      `${title}, ${detail}, fra @${handle}`,
  },
  deleteConfirm: {
    title: "Slet ønsket?",
    consequence: (subject: string) => `Du får ikke længere besked om ${subject}.`,
    confirmLabel: "Slet ønske",
    cancelLabel: "Annuller",
  },
  form: {
    back: "Tilbage",
    type: "Type",
    size: "Størrelse",
    side: "Klub eller landshold",
    choose: "Vælg",
    season: "Sæson",
    openSeason: "Alle sæsoner",
    any: "Alle",
    matches: (count: number) => {
      if (count === 0) {
        return "Ingen matcher lige nu";
      }
      return count === 1 ? "1 trøje matcher lige nu" : `${count} trøjer matcher lige nu`;
    },
  },
  sell: {
    header: "Ønsker",
    title: "Få besked, når trøjen dukker op",
    body: "Vi siger til, når en samler åbner den for bud.",
    exampleLabel: (title: string, newLabel: string) =>
      `Eksempel på et ønske, ${title}, ${newLabel}`,
    exampleTitle: "Arsenal, hjemme",
    exampleDetail: "Størrelse M",
    exampleNew: "2 nye",
    exampleCaption: "Eksempel",
  },
};

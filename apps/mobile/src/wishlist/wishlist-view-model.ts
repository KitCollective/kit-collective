import type { WishlistEntry, WishlistMatch } from "@kit/api-contract";
import { markPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { sendBidHrefReturningTo } from "@/search/send-bid-return";

export type WishMatchPhoto = {
  jerseyId: string;
  thumbUrl: string | null;
  handle: string;
  /** The foreign jersey's page. */
  route: string;
  accessibilityLabel: string;
};

export type WishRowView = {
  id: string;
  title: string;
  /** The size line under the title. */
  detail: string;
  /** Short print of the season: `11/12`, `2006`. Null when any season will do. */
  season: string | null;
  /** The name the crest stands for. */
  mark: string;
  /** Where the side's mark is served; null for a wish without a side. */
  crestPath: string | null;
  /** What the wish is about, for the delete sentence. */
  subject: string;
  accessibilityLabel: string;
};

/** A wish with at least one Match: the newest large, the rest beside it. */
export type FoundWishView = WishRowView & {
  match: WishMatchPhoto;
  others: WishMatchPhoto[];
  line: string;
  /** The large Match has not been seen before: its found-wish moment is owed. */
  isNewMatch: boolean;
  newLabel: string | null;
  bidLabel: string;
  bidRoute: string;
};

export type WishlistLapsedCard = { title: string; body: string; buttonLabel: string };

export type WishlistViewModel = {
  page: "empty" | "list";
  found: FoundWishView[];
  searching: WishRowView[];
  /** Heads the rows only when something above them is found. */
  searchingHeading: string | null;
  /** Set once Plus has expired. It sits first on the list. */
  lapsedCard: WishlistLapsedCard | null;
  canAdd: boolean;
  /** What a row ends with: More, or only Slet once Plus has expired. */
  rowAction: "more" | "delete";
};

const TWO_YEAR_SEASON = /^\d{2}(\d{2}\/\d{2})$/;

function sideOf(entry: WishlistEntry): string | null {
  return entry.clubLabel ?? entry.nationalTeamLabel;
}

function buildRow(entry: WishlistEntry): WishRowView {
  const side = sideOf(entry);
  const type = entry.typeLabel;
  const season = entry.seasonLabel?.replace(TWO_YEAR_SEASON, "$1") ?? null;
  // A wish for a season alone has nothing else to be called by, so the season is its title.
  const title = side
    ? [side, type?.toLowerCase()].filter(Boolean).join(", ")
    : (type ?? entry.seasonLabel ?? copy.wishlist.list.openSeason);
  const seasonInTitle = !side && !type;
  const detail = entry.sizeLabel
    ? copy.wishlist.list.size(entry.sizeLabel)
    : copy.wishlist.list.openSize;
  const named = [side ?? type ?? entry.seasonLabel, side || type ? season : null]
    .filter(Boolean)
    .join(" ");
  const subject = side && type ? `${named}, ${type.toLowerCase()}` : named;

  return {
    id: entry.id,
    title,
    detail,
    season: seasonInTitle ? null : season,
    mark: side ?? title,
    crestPath: markPath(entry),
    subject,
    accessibilityLabel: [
      title,
      seasonInTitle ? null : (season ?? copy.wishlist.list.openSeason),
      detail,
      copy.wishlist.list.newMatches(entry.unseenCount),
    ]
      .filter(Boolean)
      .join(", "),
  };
}

function foundLine(match: WishlistMatch, now: Date): string {
  const found = new Date(match.foundAt);
  const startOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Rounded: a day with a clock change is not 24 hours long.
  const days = Math.round((startOfDay(now) - startOfDay(found)) / 86_400_000);
  const when =
    days <= 0
      ? copy.wishlist.list.today
      : days === 1
        ? copy.wishlist.list.yesterday
        : days < 7
          ? copy.wishlist.list.daysAgo(days)
          : copy.wishlist.list.onDate(found.getDate(), found.getMonth());
  return copy.wishlist.list.foundLine(when, match.ownerHandle);
}

function buildMatchPhoto(row: WishRowView, match: WishlistMatch): WishMatchPhoto {
  return {
    jerseyId: match.jerseyId,
    thumbUrl: match.thumbUrl,
    handle: match.ownerHandle,
    route: `/search/${match.jerseyId}`,
    accessibilityLabel: copy.wishlist.list.matchLabel(row.title, row.detail, match.ownerHandle),
  };
}

/** The API lists a wish's Matches newest first. */
function buildFound(entry: WishlistEntry, newest: WishlistMatch, now: Date): FoundWishView {
  const row = buildRow(entry);
  const unseen = entry.unseenCount;
  return {
    ...row,
    match: buildMatchPhoto(row, newest),
    others: entry.matches.slice(1).map((match) => buildMatchPhoto(row, match)),
    line: foundLine(newest, now),
    isNewMatch: !newest.seen,
    newLabel: unseen === 0 ? null : copy.wishlist.list.newBadge(unseen),
    bidLabel: copy.wishlist.list.bid,
    bidRoute: sendBidHrefReturningTo(
      `/(tabs)/search/send-bid/${newest.jerseyId}`,
      "/(tabs)/wishlist",
    ),
  };
}

/** Drops the Matches, which a cached list from before Plus expired still carries. */
function buildLapsedRow(entry: WishlistEntry): WishRowView {
  const row = buildRow(entry);
  return {
    ...row,
    accessibilityLabel: row.accessibilityLabel.replace(
      `, ${copy.wishlist.list.newMatches(entry.unseenCount)}`,
      "",
    ),
  };
}

export function buildWishlistViewModel(
  entries: WishlistEntry[],
  access: "list" | "lapsed" = "list",
  now: Date = new Date(),
): WishlistViewModel {
  const lapsed = access === "lapsed";
  const found: Array<{ wish: FoundWishView; foundAt: string }> = [];
  const searching: WishRowView[] = [];
  for (const entry of entries) {
    const newest = entry.matches[0];
    if (lapsed) {
      searching.push(buildLapsedRow(entry));
    } else if (newest) {
      found.push({ wish: buildFound(entry, newest, now), foundAt: newest.foundAt });
    } else {
      searching.push(buildRow(entry));
    }
  }

  return {
    page: entries.length === 0 ? "empty" : "list",
    found: found.sort((a, b) => b.foundAt.localeCompare(a.foundAt)).map((item) => item.wish),
    searching,
    searchingHeading:
      found.length > 0 && searching.length > 0 ? copy.wishlist.list.searchingHeading : null,
    lapsedCard: lapsed ? copy.wishlist.list.lapsedCard : null,
    canAdd: !lapsed,
    rowAction: lapsed ? "delete" : "more",
  };
}

export function wishDeleteConfirm(row: Pick<WishRowView, "subject">) {
  const words = copy.wishlist.deleteConfirm;
  return {
    title: words.title,
    consequence: words.consequence(row.subject),
    confirmLabel: words.confirmLabel,
    cancelLabel: words.cancelLabel,
  };
}

import type {
  CollectionConversations,
  CollectionDiscoverHome,
  CollectionJersey,
  CollectionShortcut,
  WishlistEntry,
} from "@kit/api-contract";
import { PLACE_ORDER, type PlaceId } from "./place-swipe";

export type PlaceOverviewSnapshot = {
  collection: {
    jerseys: CollectionJersey[];
    allJerseys: CollectionJersey[];
    totalJerseyCount: number;
    shortcuts: CollectionShortcut[];
  };
  /** The Indbakke response: waiting Buds and Conversations in one. */
  inbox: CollectionConversations;
  search: {
    home: CollectionDiscoverHome;
  };
  wishlist: {
    entries: WishlistEntry[];
  };
  profile: {
    favoriteCount: number;
  };
};

const snapshots: Partial<PlaceOverviewSnapshot> = {};
const listeners = new Set<() => void>();

function notifyPlaceOverviews(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function readPlaceOverview<K extends PlaceId>(
  place: K,
): PlaceOverviewSnapshot[K] | undefined {
  return snapshots[place];
}

export function writePlaceOverview<K extends PlaceId>(
  place: K,
  snapshot: PlaceOverviewSnapshot[K],
): void {
  snapshots[place] = snapshot;
  notifyPlaceOverviews();
}

/** Drops one place's snapshot, so it is fetched again instead of showing what no longer holds. */
export function forgetPlaceOverview(place: PlaceId): void {
  delete snapshots[place];
  notifyPlaceOverviews();
}

export function clearPlaceOverviews(): void {
  for (const place of PLACE_ORDER) {
    delete snapshots[place];
  }
  notifyPlaceOverviews();
}

export function subscribePlaceOverviews(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

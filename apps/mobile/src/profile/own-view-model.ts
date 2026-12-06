import type { CollectionJersey } from "@kit/api-contract";
import { filterCount, NO_COLLECTION_FILTERS } from "@/collection/collection-filter";
import { buildCollectionView, type CollectionTile } from "@/collection/collection-view-model";
import { copy } from "@/locales";

export type OwnViewTab = "all" | "open";

/** Se som andre: what another Collector can see, so private jerseys are left out first. */
export function ownProfileView(
  jerseys: CollectionJersey[],
  tab: OwnViewTab,
): { tabs: { value: OwnViewTab; label: string }[]; tiles: CollectionTile[] } {
  const visible = jerseys.filter((jersey) => !jersey.private);
  const openForBids = { ...NO_COLLECTION_FILTERS, showOnly: ["openForBids" as const] };
  const view = buildCollectionView({
    jerseys: visible,
    filters: tab === "open" ? openForBids : NO_COLLECTION_FILTERS,
    sort: "newest",
  });
  return {
    tabs: [
      { value: "all", label: copy.profile.tabAll(visible.length) },
      { value: "open", label: copy.profile.tabOpen(filterCount(visible, openForBids)) },
    ],
    // Waiting bids are the owner's business, not what others see.
    tiles: view.groups.flatMap((group) => group.tiles).map(({ pill: _pill, ...tile }) => tile),
  };
}

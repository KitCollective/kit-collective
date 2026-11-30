import type { CollectionJersey } from "@kit/api-contract";
import { buildCollectionView, type CollectionTile } from "@/collection/collection-view-model";
import { copy } from "@/locales";

export type OwnViewTab = "all" | "open";

/** Se som andre: what another Collector can see, so private jerseys are left out first. */
export function ownProfileView(
  jerseys: CollectionJersey[],
  tab: OwnViewTab,
): { tabs: { value: OwnViewTab; label: string }[]; tiles: CollectionTile[] } {
  const visible = jerseys.filter((jersey) => !jersey.private);
  const view = buildCollectionView({
    jerseys: visible,
    teamKey: null,
    view: tab,
    sort: "latest",
  });
  return {
    tabs: [
      { value: "all", label: copy.profile.tabAll(view.viewCounts.all) },
      { value: "open", label: copy.profile.tabOpen(view.viewCounts.open) },
    ],
    // Waiting bids are the owner's business, not what others see.
    tiles: view.groups.flatMap((group) => group.tiles).map(({ pill: _pill, ...tile }) => tile),
  };
}

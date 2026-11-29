import type { CollectionJersey } from "@kit/api-contract";
import { buildCollectionView, type CollectionTile } from "@/collection/collection-view-model";
import { PROFILE_COPY } from "./profile-copy";

export type OwnViewTab = "all" | "open";

/** Se som andre: what another Collector can see, so private jerseys are left out first. */
export function ownProfileView(
  jerseys: CollectionJersey[],
  tab: OwnViewTab,
): { tabs: { value: OwnViewTab; label: string }[]; tiles: CollectionTile[] } {
  const visible = jerseys.filter((jersey) => !jersey.private);
  const view = buildCollectionView({
    allJerseys: visible,
    jerseys: visible,
    view: tab,
    sort: "latest",
  });
  return {
    tabs: [
      { value: "all", label: PROFILE_COPY.tabAll(view.viewCounts.all) },
      { value: "open", label: PROFILE_COPY.tabOpen(view.viewCounts.open) },
    ],
    // Waiting bids are the owner's business, not what others see.
    tiles: view.groups.flatMap((group) => group.tiles).map(({ pill: _pill, ...tile }) => tile),
  };
}

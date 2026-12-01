import type { Theme } from "@/kit-theme/theme";

export function jerseyOfferTileStyle(theme: Theme) {
  return {
    container: { flex: 1, gap: theme.space.xs },
    // Where JerseyTile puts its one badge.
    mark: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    // At large text the size moves under the season instead of squeezing it.
    seasonRow: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "baseline" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.xs,
    },
  };
}

/** The accessible name carries everything the card shows, the mark included. */
export function jerseyOfferTileLabel({
  season,
  size,
  detail,
  owner,
  mark,
}: {
  season: string;
  size: string;
  detail: string;
  owner: string;
  mark?: string;
}): string {
  return [season, size, detail, owner, mark].filter(Boolean).join(", ");
}

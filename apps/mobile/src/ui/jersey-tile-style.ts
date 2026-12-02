import type { Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";

export function jerseyTileStyle(theme: Theme, { largeText = false }: { largeText?: boolean } = {}) {
  return {
    container: { flex: 1, gap: theme.space.sm },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    lock: {
      position: "absolute" as const,
      top: theme.space.sm,
      left: theme.space.sm,
      padding: theme.space.xs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillPrimary,
    },
    caption: { gap: theme.space.xxs },
    // With large text half a screen holds one word, not a crest, a club and a season.
    leadRow: {
      flexDirection: largeText ? ("column" as const) : ("row" as const),
      alignItems: largeText ? ("flex-start" as const) : ("center" as const),
      gap: theme.space.xs,
    },
    club: largeText ? {} : { flex: 1 },
    clubLines: largeText ? undefined : 1,
  };
}

/** One badge on the photo: what waits for the Collector, else the lock of a private jersey. */
export function jerseyTileBadge({ isPrivate, pill }: { isPrivate?: boolean; pill?: string }) {
  if (pill) {
    return { kind: "pill" as const, label: pill };
  }
  return isPrivate ? { kind: "lock" as const } : null;
}

/** The accessible name carries everything the tile shows. */
export function jerseyTileLabel({
  club,
  season,
  detail,
  isPrivate,
  pill,
}: {
  club: string;
  season: string;
  detail?: string;
  isPrivate?: boolean;
  pill?: string;
}): string {
  return [club, season, detail, isPrivate ? copy.ui.jerseyTile.private : undefined, pill]
    .filter(Boolean)
    .join(", ");
}

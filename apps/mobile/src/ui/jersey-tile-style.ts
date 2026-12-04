import type { Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";

export function jerseyTileStyle(theme: Theme, { largeText = false }: { largeText?: boolean } = {}) {
  return {
    container: { flex: 1, gap: theme.space.sm },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    /** "Ny" after a hang-up: `fill.primary`; the other pills keep `StatusPill`'s attention. */
    primaryPill: {
      alignSelf: "flex-start" as const,
      paddingHorizontal: theme.space.sm,
      paddingVertical: theme.space.xxs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillPrimary,
    },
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

/** "Ny" is `primary`; "N bud" and "Mangler …" are `attention`. */
export type JerseyTilePillTone = "attention" | "primary";

/**
 * The lock's colour for each status pill (Samling 2.1, A Tiles): "Ny" on `fill.primary`, "N bud"
 * on the bid colour, "Mangler sæson" / "Mangler hold" on the warning tone. The bid colour and the
 * warning tone are both `attention` today (Opstramning 4 renamed `warning` to `attention`).
 */
export const TILE_PILL_TONES = {
  new: "primary",
  bids: "attention",
  missingSeason: "attention",
  missingSide: "attention",
} as const satisfies Record<string, JerseyTilePillTone>;

export type TilePillKind = keyof typeof TILE_PILL_TONES;

/** One badge on the photo: what waits for the Collector, else the lock of a private jersey. */
export function jerseyTileBadge({
  isPrivate,
  pill,
  pillTone = "attention",
}: {
  isPrivate?: boolean;
  pill?: string;
  pillTone?: JerseyTilePillTone;
}) {
  if (pill) {
    return { kind: "pill" as const, label: pill, tone: pillTone };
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

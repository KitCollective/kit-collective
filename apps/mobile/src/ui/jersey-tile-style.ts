import type { Theme } from "@/kit-theme/theme";

export function jerseyTileStyle(theme: Theme) {
  return {
    container: { flex: 1, gap: theme.space.sm },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    caption: { gap: theme.space.xxs },
    leadRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.xs },
    club: { flex: 1 },
  };
}

/** The accessible name carries everything the tile shows. */
export function jerseyTileLabel({
  club,
  season,
  detail,
  pill,
}: {
  club: string;
  season: string;
  detail?: string;
  pill?: string;
}): string {
  return [club, season, detail, pill].filter(Boolean).join(", ");
}

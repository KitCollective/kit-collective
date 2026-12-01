import type { Theme } from "@/kit-theme/theme";

/** An average letter of the name face, as a share of its size. */
const nameLetterEm = 0.62;

/**
 * The room the name asks for before the season is moved under it: enough for its longest
 * word, so the name wraps between words and never inside one.
 */
function nameBasis(theme: Theme, title: string, fontScale: number): number {
  const longest = Math.max(0, ...title.split(/\s+/).map((word) => word.length));
  const word = longest * theme.type.title.fontSize * nameLetterEm;

  return Math.round(Math.max(theme.space.xxxl * 3, word) * fontScale);
}

/** The targets carry the vertical padding, so each is a full hit target without extra rows. */
export function jerseyHeaderStyle(
  theme: Theme,
  { title = "", fontScale = 1 }: { title?: string; fontScale?: number } = {},
) {
  return {
    container: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      columnGap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    text: { flexGrow: 1, flexShrink: 1, flexBasis: nameBasis(theme, title, fontScale) },
    name: {
      minHeight: theme.size.hitTarget,
      justifyContent: "flex-end" as const,
      paddingTop: theme.space.lg,
    },
    details: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      columnGap: theme.space.xs,
    },
    detail: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      paddingBottom: theme.space.md,
    },
    season: {
      minHeight: theme.size.hitTarget,
      justifyContent: "center" as const,
      flexShrink: 1,
    },
  };
}

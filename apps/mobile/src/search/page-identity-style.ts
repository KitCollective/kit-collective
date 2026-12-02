import type { Theme } from "@/kit-theme/theme";

/** What a page below Søg is about: a mark or an avatar, a name, one line under it. */
export function pageIdentityStyle(
  theme: Theme,
  { largeText = false }: { largeText?: boolean } = {},
) {
  return {
    // With large text the name takes the whole width: mark, name and season stand under each other.
    row: {
      flexDirection: largeText ? ("column" as const) : ("row" as const),
      alignItems: largeText ? ("flex-start" as const) : ("center" as const),
      gap: theme.space.lg,
      paddingHorizontal: theme.space.lg,
    },
    text: largeText ? { alignSelf: "stretch" as const } : { flex: 1 },
    block: { paddingHorizontal: theme.space.lg, gap: theme.space.md },
    tabs: { paddingHorizontal: theme.space.lg },
  };
}

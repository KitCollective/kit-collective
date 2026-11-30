import type { Theme } from "@/kit-theme/theme";

/** What a page below Søg is about: a mark or an avatar, a name, one line under it. */
export function pageIdentityStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.lg,
      paddingHorizontal: theme.space.lg,
    },
    text: { flex: 1 },
    block: { paddingHorizontal: theme.space.lg, gap: theme.space.md },
    tabs: { paddingHorizontal: theme.space.lg },
  };
}

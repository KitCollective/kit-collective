import type { Theme } from "@/kit-theme/theme";

export function conversationMoreSheetsStyle(theme: Theme) {
  return {
    // The rows bring their own inset; the Sheet's is taken back around them.
    rows: { marginHorizontal: -theme.space.lg },
    profile: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      marginHorizontal: theme.space.lg,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    profileText: { flex: 1, gap: theme.space.xxs },
    footer: { paddingBottom: theme.space.lg },
  };
}

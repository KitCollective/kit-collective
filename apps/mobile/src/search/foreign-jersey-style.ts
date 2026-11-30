import type { Theme } from "@/kit-theme/theme";

export function foreignPhotosStyle(theme: Theme, { topInset }: { topInset: number }) {
  return {
    chrome: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: theme.space.lg,
      paddingTop: topInset + theme.space.sm,
    },
    trailing: { flexDirection: "row" as const, gap: theme.space.sm },
    count: {
      position: "absolute" as const,
      right: theme.space.lg,
      bottom: theme.space.lg,
      paddingHorizontal: theme.space.md,
      paddingVertical: theme.space.xxs,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.surface,
    },
  };
}

export function foreignOwnerRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      marginHorizontal: theme.space.lg,
      borderTopColor: theme.color.borderSubtle,
    },
    text: { flex: 1 },
  };
}

/** Dit bud and the amount, in the place of Send bud while the Bud waits. */
export function ownBidRowStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.button,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    status: { flex: 1 },
  };
}

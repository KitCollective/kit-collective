import type { Theme } from "@/kit-theme/theme";

export function wishFormStyle(theme: Theme, { disabled }: { disabled: boolean }) {
  return {
    body: { flex: 1 },
    rows: { paddingHorizontal: theme.space.lg },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.row,
      paddingVertical: theme.space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    label: { flex: 1 },
    value: { flexShrink: 1 },
    labelColor: disabled ? ("contentDisabled" as const) : ("contentPrimary" as const),
    valueColor: disabled ? ("contentDisabled" as const) : ("contentPrimary" as const),
    unsetColor: disabled ? ("contentDisabled" as const) : ("contentSecondary" as const),
    field: {
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.xl - theme.space.xs,
    },
    matches: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      paddingBottom: theme.space.md,
    },
    matchesAfterPhotos: { flex: 1, paddingLeft: theme.space.xs },
    matchesAlone: { flex: 1 },
    dock: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm },
    dockGap: theme.space.lg,
  };
}

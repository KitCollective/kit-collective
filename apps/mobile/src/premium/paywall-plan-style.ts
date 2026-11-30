import type { Theme } from "@/kit-theme/theme";

/** One plan, a radio row. The chosen one has an ink outline; the one dark button buys it. */
export function paywallPlanStyle(
  theme: Theme,
  { selected, disabled }: { selected: boolean; disabled: boolean },
) {
  const ink = disabled ? theme.color.contentDisabled : theme.color.contentPrimary;

  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderRadius: theme.radius.lg,
      // The same width either way, so choosing a plan moves nothing.
      borderWidth: theme.space.xxs,
      borderColor: selected ? ink : theme.color.borderSubtle,
    },
    radio: {
      width: theme.size.crest.sm,
      height: theme.size.crest.sm,
      borderRadius: theme.radius.pill,
      borderWidth: selected ? theme.space.xs + theme.space.xxs : theme.space.xxs,
      borderColor: selected ? ink : theme.color.contentDisabled,
    },
    text: { flex: 1, gap: theme.space.xxs },
    title: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
    },
    badge: {
      paddingHorizontal: theme.space.sm,
      paddingVertical: theme.space.xxs,
      borderRadius: theme.radius.pill,
      backgroundColor: ink,
    },
    price: { flexDirection: "row" as const, alignItems: "baseline" as const, gap: theme.space.xs },
    textColor: disabled ? ("contentDisabled" as const) : ("contentPrimary" as const),
    quietColor: disabled ? ("contentDisabled" as const) : ("contentSecondary" as const),
  };
}

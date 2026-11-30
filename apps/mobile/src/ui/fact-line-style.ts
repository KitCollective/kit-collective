import type { Theme } from "@/kit-theme/theme";

export function factLineStyle(theme: Theme, { last }: { last: boolean }) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.lg,
      minHeight: theme.size.row,
      borderBottomWidth: last ? 0 : 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    // A shared width, so the values of the rows line up.
    label: { width: theme.size.row },
    value: { flex: 1 },
    skeleton: { width: theme.size.row * 2 },
    revealDuration: theme.motion.reduced ? 0 : theme.motion.duration.base,
  };
}

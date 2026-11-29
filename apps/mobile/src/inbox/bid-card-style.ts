import type { Theme } from "@/kit-theme/theme";

const CARD_WIDTH = 300;

export function bidCardStyle(
  theme: Theme,
  { align, waiting }: { align: "start" | "end"; waiting: boolean },
) {
  return {
    card: {
      width: CARD_WIDTH,
      maxWidth: "100%" as const,
      alignSelf: align === "end" ? ("flex-end" as const) : ("flex-start" as const),
      borderWidth: 1,
      // Only a Bud that waits for the Collector is outlined.
      borderColor: waiting ? theme.color.contentPrimary : theme.color.borderSubtle,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.surface,
      overflow: "hidden" as const,
    },
    // The frame is wider than the 4:5 photo and cuts it where the name and number sit.
    photoFrame: { aspectRatio: 300 / 170, overflow: "hidden" as const },
    photoShift: { marginTop: "-22%" as const },
    jersey: { paddingHorizontal: theme.space.md, paddingTop: theme.space.md },
    body: { paddingHorizontal: theme.space.md, gap: theme.space.sm, paddingBottom: theme.space.md },
    amountRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
    },
    whoLine: { flex: 1 },
    statusRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget,
    },
    actions: {
      flexDirection: "row" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.md,
      paddingBottom: theme.space.md,
    },
    action: { flex: 1 },
  };
}

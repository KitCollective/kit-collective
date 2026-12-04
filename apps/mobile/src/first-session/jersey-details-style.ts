import type { Theme } from "@/kit-theme/theme";
import { textStyle } from "@/ui/text-style";

export function jerseyDetailsStyle(theme: Theme, fontsEnabled: boolean) {
  const { space, color, radius } = theme;
  const skeletonBar = {
    height: space.md,
    backgroundColor: color.fillSecondary,
    borderRadius: radius.sm,
  };

  return {
    container: { flex: 1, backgroundColor: color.canvas },
    scrollContent: { padding: space.lg, gap: space.lg, paddingBottom: space.lg },
    section: { gap: space.sm },
    photoRow: { flexDirection: "row" as const, gap: space.sm },
    chipRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: space.sm },
    loader: { paddingVertical: space.lg },
    visionActions: { flexDirection: "row" as const, gap: space.sm },
    visionSkeleton: { gap: space.sm, paddingVertical: space.sm, backgroundColor: color.surface },
    visionSkeletonBar: { ...skeletonBar, width: "72%" as const },
    visionSkeletonBarShort: { ...skeletonBar, width: "44%" as const },
    /** The pills under the fields; they wrap at large text (Large text, rule 6). */
    pillRow: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "flex-start" as const,
      gap: space.sm,
    },
    notesInput: {
      ...textStyle(theme, { variant: "body", fontsEnabled }),
      minHeight: theme.size.rowTall + theme.space.xxxl,
      borderWidth: 1,
      borderColor: color.borderSubtle,
      borderRadius: radius.sm,
      backgroundColor: color.surface,
      padding: space.md,
      textAlignVertical: "top" as const,
    },
  };
}

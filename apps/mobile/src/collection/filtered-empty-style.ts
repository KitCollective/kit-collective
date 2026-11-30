import type { Theme } from "@/kit-theme/theme";

/** A filter that finds nothing: one empty hanger on the rail, the answer and the way back. */
export function filteredEmptyStyle(theme: Theme) {
  return {
    container: { alignSelf: "stretch" as const, gap: theme.space.xl, paddingTop: theme.space.lg },
    art: { alignSelf: "stretch" as const },
    rail: {
      position: "absolute" as const,
      left: 0,
      right: 0,
      top: theme.space.lg,
      height: theme.size.rail,
      backgroundColor: theme.color.rail,
    },
    hanger: { paddingLeft: theme.space.xl },
    hangerColor: theme.color.contentDisabled,
    copy: { gap: theme.space.xl, paddingHorizontal: theme.space.lg },
  };
}

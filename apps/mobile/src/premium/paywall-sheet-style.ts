import type { Theme } from "@/kit-theme/theme";

export function paywallSheetStyle(theme: Theme) {
  const aboveTitle = (theme.size.hitTarget - theme.type.title.lineHeight) / 2;

  return {
    // Beside the sheet's title: pulled up over it and the gap under it.
    close: {
      alignSelf: "flex-end" as const,
      marginTop: -(theme.type.title.lineHeight + theme.space.md + aboveTitle),
      marginBottom: -aboveTitle,
    },
    // With no title to sit beside, it takes its own line above the rail.
    closeAlone: { alignSelf: "flex-end" as const, marginTop: -theme.space.md },
    // Scrolls when large text outgrows the sheet; the button and links stay in view.
    scroll: { flexShrink: 1 },
    content: { gap: theme.space.md },
    pitch: { gap: theme.space.sm },
    benefits: { gap: theme.space.sm },
    plans: { gap: theme.space.sm },
    footer: { gap: theme.space.sm, paddingTop: theme.space.md, paddingBottom: theme.space.sm },
    links: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      justifyContent: "center" as const,
    },
  };
}

import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "@/ui/text-style";

export type ThreadRowState = {
  /** An accessibility text size: the time and the amount go under the name, not beside it. */
  largeText?: boolean;
  unread: boolean;
  /** The row whose thread is open beside the list (wide layout). */
  selected: boolean;
};

export function threadRowStyle(
  theme: Theme,
  { unread, selected, largeText = false }: ThreadRowState,
) {
  const snippetColor: TextColor = unread ? "contentPrimary" : "contentSecondary";

  return {
    // A minimum, never a fixed height: the lines grow with Dynamic Type.
    row: {
      minHeight: theme.size.rowTall,
      paddingLeft: theme.space.lg - theme.space.xxs,
      paddingRight: theme.space.lg,
      borderLeftWidth: theme.space.xxs,
      borderLeftColor: selected ? theme.color.fillPrimary : "transparent",
      backgroundColor: selected ? theme.color.fillSecondary : theme.color.canvas,
    },
    // The hairline sits under the content, inset like the row itself.
    body: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingVertical: theme.space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    main: { flex: 1, gap: theme.space.xxs },
    topLine: largeText
      ? { gap: theme.space.xxs }
      : {
          flexDirection: "row" as const,
          alignItems: "baseline" as const,
          gap: theme.space.sm,
        },
    handle: { flexShrink: 1 },
    thumb: { width: theme.size.avatar.md },
    amount: {
      ...(largeText ? { alignSelf: "flex-start" as const } : {}),
      borderBottomWidth: theme.size.rail,
      borderBottomColor: theme.color.attention,
    },
    dot: {
      width: theme.space.sm,
      height: theme.space.sm,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillPrimary,
    },
    snippetColor,
  };
}

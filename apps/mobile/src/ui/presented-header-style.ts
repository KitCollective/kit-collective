import type { TextStyle } from "react-native";
import type { Theme } from "@/kit-theme/theme";
import { textStyle } from "./text-style";

/**
 * Saira Extra Condensed's own line is 1.574 em, and in it the middle of the capitals sits at the
 * middle of the line (descender 0.439 em plus half a 0.688 em capital). Left at that natural line,
 * the capitals stay centred on the row when the title is shrunk to fit.
 */
const printNaturalLineEm = 1.574;

export function presentedHeaderStyle(theme: Theme) {
  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    /** Takes the room between the button and the action, so a long title shrinks, never them. */
    title: { flex: 1, minWidth: 0 },
    /** Holds the action's right edge when there is no title to push it there. */
    spacer: { flex: 1 },
    /** With large text the action leaves the row for a line of its own (Large text, rule 6). */
    wrappedAction: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.sm,
    },
  };
}

/**
 * The row's `screenTitle`, fitted to one line. The printed face's usual line height and margins
 * are built for its full size: shrunk to fit, its capitals would drop below the row's middle.
 * Here the face keeps its natural line, and an equal negative margin above and below gives the
 * row back the role's own height, so the capitals stay centred at any fitted size.
 */
export function presentedTitleStyle(theme: Theme, fontsEnabled: boolean): TextStyle {
  const base = textStyle(theme, { variant: "screenTitle", fontsEnabled });
  if (!fontsEnabled) {
    return base;
  }
  const role = theme.type.screenTitle;
  const overhang = (Math.ceil(role.fontSize * printNaturalLineEm) - role.lineHeight) / 2;
  const { lineHeight: _lineHeight, marginTop: _top, marginBottom: _bottom, ...face } = base;
  return { ...face, marginVertical: -overhang };
}

import type { Theme } from "@/kit-theme/theme";

export type CrestSize = keyof Theme["size"]["crest"];

export function crestStyle(
  theme: Theme,
  { size, plate, hasMark }: { size: CrestSize; plate: boolean; hasMark: boolean },
) {
  const side = theme.size.crest[size];
  // Some marks are black on transparent; in dark they need something light behind them.
  const plated = hasMark && plate && theme.scheme === "dark";

  return {
    box: {
      width: side,
      height: side,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      ...(hasMark
        ? {}
        : { backgroundColor: theme.color.fillTertiary, borderRadius: theme.radius.pill }),
      ...(plated
        ? { backgroundColor: theme.color.contentPrimary, borderRadius: theme.radius.sm }
        : {}),
    },
    textVariant: side >= theme.size.crest.lg ? ("headingSm" as const) : ("caption" as const),
  };
}

/** The text that stands in for a mark that is missing. */
export function crestInitial(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("da-DK");
}

import type { Theme } from "@/kit-theme/theme";

export type SpaceToken = keyof Theme["space"];
export type Align = "start" | "center" | "end" | "stretch" | "baseline";
export type Justify = "start" | "center" | "end" | "between";

const alignValue = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline",
} as const;

const justifyValue = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
} as const;

export type StackOptions = {
  gap?: SpaceToken;
  align?: Align;
  justify?: Justify;
  /** Takes the room that is left, to push what follows to the bottom. */
  fill?: boolean;
};
export type InlineOptions = StackOptions & { wrap?: boolean };
export type InsetOptions = { all?: SpaceToken; x?: SpaceToken; y?: SpaceToken; fill?: boolean };

export function stackStyle(theme: Theme, { gap, align, justify, fill }: StackOptions) {
  return {
    flexDirection: "column" as const,
    ...(fill ? { flex: 1 } : {}),
    ...(align ? { alignItems: alignValue[align] } : {}),
    ...(justify ? { justifyContent: justifyValue[justify] } : {}),
    ...(gap ? { gap: theme.space[gap] } : {}),
  };
}

export function inlineStyle(theme: Theme, { gap, align = "center", justify, wrap }: InlineOptions) {
  return {
    flexDirection: "row" as const,
    alignItems: alignValue[align],
    ...(justify ? { justifyContent: justifyValue[justify] } : {}),
    ...(gap ? { gap: theme.space[gap] } : {}),
    ...(wrap ? { flexWrap: "wrap" as const } : {}),
  };
}

export function insetStyle(theme: Theme, { all, x, y, fill }: InsetOptions) {
  return {
    ...(fill ? { flex: 1 } : {}),
    ...(all ? { padding: theme.space[all] } : {}),
    ...(x ? { paddingHorizontal: theme.space[x] } : {}),
    ...(y ? { paddingVertical: theme.space[y] } : {}),
  };
}

export function screenStyle(
  theme: Theme,
  { topInset, bottomInset }: { topInset: number; bottomInset?: number },
) {
  return {
    flex: 1,
    backgroundColor: theme.color.canvas,
    paddingTop: topInset,
    // A screen without a home indicator still keeps its actions off the edge.
    ...(bottomInset === undefined ? {} : { paddingBottom: Math.max(bottomInset, theme.space.lg) }),
  };
}

export function dividerStyle(theme: Theme) {
  return { backgroundColor: theme.color.borderSubtle };
}

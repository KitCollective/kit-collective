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

export type StackOptions = { gap?: SpaceToken; align?: Align; justify?: Justify };
export type InlineOptions = StackOptions & { wrap?: boolean };
export type InsetOptions = { all?: SpaceToken; x?: SpaceToken; y?: SpaceToken };

export function stackStyle(theme: Theme, { gap, align, justify }: StackOptions) {
  return {
    flexDirection: "column" as const,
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

export function insetStyle(theme: Theme, { all, x, y }: InsetOptions) {
  return {
    ...(all ? { padding: theme.space[all] } : {}),
    ...(x ? { paddingHorizontal: theme.space[x] } : {}),
    ...(y ? { paddingVertical: theme.space[y] } : {}),
  };
}

export function screenStyle(theme: Theme, { topInset }: { topInset: number }) {
  return { flex: 1, backgroundColor: theme.color.canvas, paddingTop: topInset };
}

export function dividerStyle(theme: Theme) {
  return { backgroundColor: theme.color.borderSubtle };
}

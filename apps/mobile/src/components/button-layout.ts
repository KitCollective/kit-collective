import type { Theme } from "@/kit-theme";

export type ButtonWidth = "hug" | "fill";

/** Layout styles for Button width variants — testable without React Native renderer. */
export function buttonLayoutStyles(theme: Theme, width: ButtonWidth) {
  return {
    minHeight: width === "fill" ? theme.size.button : theme.size.hitTarget,
    borderRadius: theme.radius.lg,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: theme.space.lg,
    ...(width === "fill" ? { alignSelf: "stretch" as const, width: "100%" as const } : {}),
  };
}

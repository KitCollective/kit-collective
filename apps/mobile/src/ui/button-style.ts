import type { Theme } from "@/kit-theme/theme";
import type { TextColor, TextVariant } from "./text-style";

export type ButtonVariant = "primary" | "secondary" | "destructive" | "text" | "link";
/** `waiting` is disabled with a label that says what is missing, so it stays readable. */
export type ButtonState = "rest" | "disabled" | "loading" | "waiting";
/**
 * `compact` is a pill for a quiet action, secondary. `small` is a lower pill inside a bar
 * (an AttentionBar's one action), primary unless asked otherwise.
 */
export type ButtonSize = "default" | "compact" | "small";

export function buttonStyle(
  theme: Theme,
  {
    variant: asked,
    state,
    size = "default",
  }: { variant: ButtonVariant; state: ButtonState; size?: ButtonSize },
) {
  const compact = size === "compact";
  const small = size === "small";
  const pill = compact || small;
  const variant = compact && asked !== "primary" ? "secondary" : asked;
  const look: Record<ButtonVariant, { fill: string; label: TextColor }> = {
    primary: { fill: theme.color.fillPrimary, label: "contentInverse" },
    secondary: { fill: theme.color.fillSecondary, label: "contentPrimary" },
    destructive: { fill: theme.color.danger, label: "contentInverse" },
    text: { fill: "transparent", label: "contentPrimary" },
    // A text button on the screen's own left edge.
    link: { fill: "transparent", label: "contentPrimary" },
  };
  const disabled = state === "disabled" || state === "waiting";
  const rest = look[variant];
  const bare = variant === "text" || variant === "link";
  const fill = disabled && !bare ? theme.color.fillSecondary : rest.fill;
  const disabledLabel: TextColor = state === "waiting" ? "contentSecondary" : "contentDisabled";
  const labelColor: TextColor = disabled ? disabledLabel : rest.label;
  const labelVariant: TextVariant = small ? "headingSm" : "label";

  return {
    // A minimum, never a fixed height: the label grows with Dynamic Type.
    container: {
      minHeight: small
        ? theme.size.buttonSmall
        : compact
          ? theme.space.xxl + theme.space.sm
          : bare
            ? theme.size.hitTarget
            : theme.size.button,
      borderRadius: pill ? theme.radius.pill : theme.radius.lg,
      paddingHorizontal: variant === "link" ? 0 : small ? theme.space.md : theme.space.lg,
      flexDirection: "row" as const,
      gap: theme.space.sm,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: fill,
    },
    labelColor,
    labelVariant,
    /** Around a pill, which is lower than a hit target. */
    target: pill ? { minHeight: theme.size.hitTarget, justifyContent: "center" as const } : null,
  };
}

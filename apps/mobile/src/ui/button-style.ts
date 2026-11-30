import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export type ButtonVariant = "primary" | "secondary" | "destructive" | "text" | "link";
export type ButtonState = "rest" | "disabled" | "loading";

export function buttonStyle(
  theme: Theme,
  { variant, state }: { variant: ButtonVariant; state: ButtonState },
) {
  const look: Record<ButtonVariant, { fill: string; label: TextColor }> = {
    primary: { fill: theme.color.fillPrimary, label: "contentInverse" },
    secondary: { fill: theme.color.fillSecondary, label: "contentPrimary" },
    destructive: { fill: theme.color.danger, label: "contentInverse" },
    text: { fill: "transparent", label: "contentPrimary" },
    // A text button on the screen's own left edge.
    link: { fill: "transparent", label: "contentPrimary" },
  };
  const disabled = state === "disabled";
  const rest = look[variant];
  const bare = variant === "text" || variant === "link";
  const fill = disabled && !bare ? theme.color.fillSecondary : rest.fill;
  const labelColor: TextColor = disabled ? "contentDisabled" : rest.label;

  return {
    // A minimum, never a fixed height: the label grows with Dynamic Type.
    container: {
      minHeight: bare ? theme.size.hitTarget : theme.size.button,
      borderRadius: theme.radius.lg,
      paddingHorizontal: variant === "link" ? 0 : theme.space.lg,
      flexDirection: "row" as const,
      gap: theme.space.sm,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: fill,
    },
    labelColor,
  };
}

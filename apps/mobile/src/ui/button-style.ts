import type { Theme } from "@/kit-theme/theme";
import type { TextColor } from "./text-style";

export type ButtonVariant = "primary" | "secondary" | "destructive" | "text";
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
  };
  const disabled = state === "disabled";
  const rest = look[variant];
  const fill = disabled && variant !== "text" ? theme.color.fillSecondary : rest.fill;
  const labelColor: TextColor = disabled ? "contentDisabled" : rest.label;

  return {
    // A minimum, never a fixed height: the label grows with Dynamic Type.
    container: {
      minHeight: variant === "text" ? theme.size.hitTarget : theme.size.button,
      borderRadius: theme.radius.lg,
      paddingHorizontal: theme.space.lg,
      flexDirection: "row" as const,
      gap: theme.space.sm,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: fill,
    },
    labelColor,
  };
}

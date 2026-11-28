import { Ionicons } from "@expo/vector-icons";
import { useKitTheme } from "@/kit-theme";
import type { TextColor } from "./text-style";

export type IconName = keyof typeof Ionicons.glyphMap;

/** One icon set. The size follows the theme; text glyphs are never used as icons. */
export function Icon({
  name,
  color = "contentPrimary",
  size = "md",
}: {
  name: IconName;
  color?: TextColor;
  /** `sm` is for a badge on a photo. */
  size?: "sm" | "md";
}) {
  const theme = useKitTheme();
  return (
    <Ionicons
      name={name}
      size={size === "sm" ? theme.space.lg : theme.space.xl}
      color={theme.color[color]}
      accessibilityElementsHidden
    />
  );
}

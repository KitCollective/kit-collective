import { Ionicons } from "@expo/vector-icons";
import { useKitTheme } from "@/kit-theme";
import type { TextColor } from "./text-style";

export type IconName = keyof typeof Ionicons.glyphMap;

/** One icon set. The size follows the theme; text glyphs are never used as icons. */
export function Icon({ name, color = "contentPrimary" }: { name: IconName; color?: TextColor }) {
  const theme = useKitTheme();
  return (
    <Ionicons
      name={name}
      size={theme.space.xl}
      color={theme.color[color]}
      accessibilityElementsHidden
    />
  );
}

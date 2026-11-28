import type { Theme, ThemeColor } from "@/kit-theme/theme";

export type TextVariant = keyof Theme["type"];

/** Colours text may take. Surfaces and fills are not text colours. */
export type TextColor = Extract<
  keyof ThemeColor,
  | "contentPrimary"
  | "contentSecondary"
  | "contentDisabled"
  | "contentInverse"
  | "onAttention"
  | "danger"
  | "success"
>;

export type TextOptions = {
  variant: TextVariant;
  color?: TextColor;
  align?: "left" | "center" | "right";
  /** False when the brand faces failed to load. */
  fontsEnabled?: boolean;
};

export type KitTextStyle = {
  fontFamily?: string;
  fontWeight?: "400" | "600" | "700" | "800";
  fontSize: number;
  lineHeight: number;
  color: string;
  textTransform?: "uppercase";
  textAlign?: "left" | "center" | "right";
};

/** The weight a loaded face carries in its name, for when the system face stands in. */
function weightOf(fontFamily: string): "400" | "600" | "700" | "800" {
  if (fontFamily.includes("_800")) return "800";
  if (fontFamily.includes("_700")) return "700";
  if (fontFamily.includes("_600")) return "600";
  return "400";
}

/** No height here on purpose: text must be free to grow with Dynamic Type. */
export function textStyle(
  theme: Theme,
  { variant, color = "contentPrimary", align, fontsEnabled = true }: TextOptions,
): KitTextStyle {
  const role = theme.type[variant];
  const style: KitTextStyle = {
    fontSize: role.fontSize,
    lineHeight: role.lineHeight,
    color: theme.color[color],
  };

  if (fontsEnabled) {
    style.fontFamily = role.fontFamily;
  } else {
    style.fontWeight = weightOf(role.fontFamily);
  }
  if (role.uppercase) {
    style.textTransform = "uppercase";
  }
  if (align) {
    style.textAlign = align;
  }

  return style;
}

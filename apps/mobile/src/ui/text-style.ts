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
  /** The role's lighter face, where it has one: an item that is not the chosen one. */
  quiet?: boolean;
  /** False when the brand faces failed to load. */
  fontsEnabled?: boolean;
};

export type KitTextStyle = {
  fontFamily?: string;
  fontWeight?: "400" | "600" | "700" | "800";
  fontSize: number;
  lineHeight: number;
  marginTop?: number;
  marginBottom?: number;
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

/**
 * Saira Extra Condensed is 1.574 em tall, and iOS cuts the top of any line shorter than its
 * glyphs. A line this many ems high keeps accented capitals whole.
 */
const printLineEm = 1.39;
/** Descender plus half a capital: from the bottom of a line to the middle of its capitals. */
const printCapMiddleEm = 0.439 + 0.688 / 2;

/** No height here on purpose: text must be free to grow with Dynamic Type. */
export function textStyle(
  theme: Theme,
  { variant, color = "contentPrimary", align, quiet, fontsEnabled = true }: TextOptions,
): KitTextStyle {
  const role = theme.type[variant];
  const face = (quiet && role.quietFontFamily) || role.fontFamily;
  const style: KitTextStyle = {
    fontSize: role.fontSize,
    lineHeight: role.lineHeight,
    color: theme.color[color],
  };

  if (fontsEnabled) {
    style.fontFamily = face;
    if (role.fontFamily.startsWith("SairaExtraCondensed")) {
      // The extra room is taken back above and below, so layout keeps the theme's line height
      // with the capitals in its middle.
      const tall = Math.ceil(role.fontSize * printLineEm);
      const below = Math.round(role.fontSize * printCapMiddleEm - role.lineHeight / 2);
      style.lineHeight = tall;
      style.marginTop = role.lineHeight + below - tall;
      style.marginBottom = -below;
    }
  } else {
    style.fontWeight = weightOf(face);
  }
  if (role.uppercase) {
    style.textTransform = "uppercase";
  }
  if (align) {
    style.textAlign = align;
  }

  return style;
}

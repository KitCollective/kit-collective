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

/** How far the big roles follow Dynamic Type (Large text, rule 3). The rest scale in full. */
export const BIG_ROLE_MAX_SCALE = 1.3;
const cappedVariants: readonly TextVariant[] = [
  "screenTitle",
  "screenTitleSm",
  "heroTitle",
  "numberXl",
  "season",
  "seasonMd",
  "title",
];

/** The most a role may be scaled by Dynamic Type, or undefined for a role that scales in full. */
export function maxScaleOf(variant: TextVariant): number | undefined {
  return cappedVariants.includes(variant) ? BIG_ROLE_MAX_SCALE : undefined;
}

const wrapsWhenLarge: readonly TextVariant[] = ["title", "heading", "headingSm", "label"];
const readsInFullWhenLarge: readonly TextVariant[] = ["body", "caption"];

/**
 * How many lines a text may take (Large text, rule 4). At the usual sizes what the screen asked
 * for. With large text a title, heading or label wraps and is never cut, and the secondary text
 * (body, caption) gets at least two lines; the big roles keep their own line count.
 */
export function linesFor(
  variant: TextVariant,
  requested: number | undefined,
  largeText: boolean,
): number | undefined {
  if (requested === undefined || !largeText) {
    return requested;
  }
  if (wrapsWhenLarge.includes(variant)) {
    return undefined;
  }
  return readsInFullWhenLarge.includes(variant) ? Math.max(requested, 2) : requested;
}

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

/**
 * How far below the top of a text's box the middle of its first line sits, at this Dynamic Type
 * scale. For the printed face that is the middle of its capitals, which `textStyle` places with
 * its margins; the margins do not scale, the line does. A button or mark beside a title that may
 * wrap is centred on this line (Large text, rule 4).
 */
export function firstLineMiddle(
  theme: Theme,
  {
    variant,
    fontScale,
    fontsEnabled = true,
  }: { variant: TextVariant; fontScale: number; fontsEnabled?: boolean },
): number {
  const role = theme.type[variant];
  const scale = Math.min(fontScale, maxScaleOf(variant) ?? fontScale);
  const style = textStyle(theme, { variant, fontsEnabled });
  if (style.marginTop === undefined) {
    return (scale * style.lineHeight) / 2;
  }
  return style.marginTop + scale * (style.lineHeight - role.fontSize * printCapMiddleEm);
}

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

import type { Theme } from "@/kit-theme";
import { type KitTextStyle, textStyle } from "@/ui/text-style";

export type NumberEmblemSize = "md" | "lg";
export type NumberEmblemState = "selected" | "rest" | "add";

export type NumberEmblemTileStyle = {
  width: number;
  height: number;
  borderRadius: number;
  alignItems: "center";
  justifyContent: "center";
  borderWidth: number;
  borderStyle?: "dashed";
  borderColor?: string;
  backgroundColor?: string;
};

export type NumberEmblemStyle = {
  tile: NumberEmblemTileStyle;
  /** Null on the add state: no numeral. */
  numeral: KitTextStyle | null;
  /** Null unless the state is add. */
  icon: { size: number; color: string } | null;
  /** The tile is fixed; the numeral never follows Dynamic Type. */
  allowFontScaling: false;
};

export function numberEmblemStyle(
  theme: Theme,
  size: NumberEmblemSize,
  state: NumberEmblemState,
  fontsEnabled = true,
): NumberEmblemStyle {
  const dimension = size === "lg" ? theme.size.button : theme.size.hitTarget;
  const variant = size === "lg" ? "season" : "seasonMd";
  const base = {
    width: dimension,
    height: dimension,
    borderRadius: theme.radius.md,
    alignItems: "center",
    justifyContent: "center",
  } as const;

  if (state === "add") {
    return {
      tile: {
        ...base,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: theme.color.borderSubtle,
      },
      numeral: null,
      icon: { size: theme.space.xl, color: theme.color.contentSecondary },
      allowFontScaling: false,
    };
  }

  const selected = state === "selected";
  return {
    tile: {
      ...base,
      borderWidth: 0,
      backgroundColor: selected ? theme.color.fillPrimary : theme.color.fillSecondary,
    },
    numeral: textStyle(theme, {
      variant,
      color: selected ? "contentInverse" : "contentPrimary",
      fontsEnabled,
    }),
    icon: null,
    allowFontScaling: false,
  };
}

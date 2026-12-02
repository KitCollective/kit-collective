import type { ReactNode } from "react";
import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { linesFor, maxScaleOf, type TextColor, type TextVariant, textStyle } from "./text-style";
import { useLargeText } from "./use-large-text";

/** No `style` prop on purpose: a screen picks a variant and a colour name, nothing else. */
export type TextProps = Pick<
  NativeTextProps,
  | "numberOfLines"
  | "adjustsFontSizeToFit"
  | "accessibilityRole"
  | "accessibilityLabel"
  | "testID"
  | "allowFontScaling"
  | "maxFontSizeMultiplier"
> & {
  variant: TextVariant;
  color?: TextColor;
  align?: "left" | "center" | "right";
  /** The variant's lighter face, where it has one. */
  quiet?: boolean;
  children: ReactNode;
};

export function Text({
  variant,
  color,
  align,
  quiet,
  numberOfLines,
  children,
  ...native
}: TextProps) {
  const { largeText } = useLargeText();
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();

  return (
    <NativeText
      maxFontSizeMultiplier={maxScaleOf(variant)}
      numberOfLines={linesFor(variant, numberOfLines, largeText)}
      {...native}
      style={textStyle(theme, { variant, color, align, quiet, fontsEnabled })}
    >
      {children}
    </NativeText>
  );
}

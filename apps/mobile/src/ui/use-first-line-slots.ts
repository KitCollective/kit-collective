import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { firstLineSlots } from "./screen-header-style";
import { firstLineMiddle, type TextVariant } from "./text-style";
import { useLargeText } from "./use-large-text";

/** The slots that keep a top row's buttons on the first line of a title in this role. */
export function useFirstLineSlots(variant: TextVariant) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const { fontScale } = useLargeText();
  return firstLineSlots(theme, firstLineMiddle(theme, { variant, fontScale, fontsEnabled }));
}

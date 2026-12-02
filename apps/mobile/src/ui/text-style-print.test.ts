import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { textStyle } from "@/ui/text-style";

// Saira Extra Condensed hhea: descent 0.439 em, digit height 0.688 em.
const DESCENT_EM = 0.439;
const DIGIT_HEIGHT_EM = 0.688;

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("Saira numerals in textStyle", () => {
  it.each(["numberXl", "season", "seasonMd", "seasonSm"] as const)(
    "%s leaves room above the baseline for the whole digit, so iOS does not slice the tops",
    (variant) => {
      const style = textStyle(theme, { variant, fontsEnabled: true });
      const aboveBaseline = style.lineHeight - DESCENT_EM * style.fontSize;
      expect(aboveBaseline).toBeGreaterThan(DIGIT_HEIGHT_EM * style.fontSize);
    },
  );
});

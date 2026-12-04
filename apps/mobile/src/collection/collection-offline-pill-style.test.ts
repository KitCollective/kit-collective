import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { collectionOfflinePillStyle } from "./collection-offline-pill-style";

describe("collectionOfflinePillStyle", () => {
  for (const scheme of ["light", "dark"] as const) {
    const theme = buildTheme({ scheme, reduceMotion: false });
    const style = collectionOfflinePillStyle(theme);

    it(`is a quiet pill with an attention dot in ${scheme}`, () => {
      expect(style.pill.borderRadius).toBe(theme.radius.pill);
      expect(style.pill.backgroundColor).toBe(theme.color.fillSecondary);
      expect(style.dot.backgroundColor).toBe(theme.color.attention);
    });
  }

  it("only sets minimum heights, so the label grows with Dynamic Type", () => {
    const style = collectionOfflinePillStyle(buildTheme({ scheme: "light", reduceMotion: false }));
    expect(style.pill).not.toHaveProperty("height");
    expect(style.dot).not.toHaveProperty("height");
  });
});

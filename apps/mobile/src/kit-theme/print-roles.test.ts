import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("print type roles (docs/design-system.md Trøjerummet type)", () => {
  it("sets the number and season roles in Saira Extra Condensed", () => {
    for (const role of ["numberXl", "season", "seasonMd", "seasonSm"] as const) {
      expect(theme.type[role].fontFamily).toMatch(/^SairaExtraCondensed_/);
    }
  });

  it("keeps the locked sizes", () => {
    expect(theme.type.numberXl.fontSize).toBe(52);
    expect(theme.type.season.fontSize).toBe(44);
    expect(theme.type.seasonMd.fontSize).toBe(28);
    expect(theme.type.seasonSm.fontSize).toBe(22);
  });
});

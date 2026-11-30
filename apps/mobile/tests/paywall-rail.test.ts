import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { paywallRailStyle } from "@/premium/paywall-rail-style";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
const theme = (reduceMotion: boolean) => buildTheme({ scheme: "light", reduceMotion });

describe("the jersey that lands on the paywall rail", () => {
  it("drops onto the rail, swings once and comes to rest, after the sheet has risen", () => {
    const { landing } = paywallRailStyle(theme(false));
    const frames = Object.values(landing.animationName);
    expect(frames[0]).toEqual({ opacity: 0, transform: [{ translateY: -24 }, { rotate: "0deg" }] });
    expect(frames.at(-1)).toEqual({
      opacity: 1,
      transform: [{ translateY: 0 }, { rotate: "0deg" }],
    });
    expect(frames.map((frame) => frame.transform[1].rotate)).toContain("3deg");
    expect(landing.animationDelay).toBe(theme(false).motion.spring.sheet.duration);
    expect(landing.animationDuration).toBeLessThan(700);
    expect(landing.animationFillMode).toBe("both");
  });

  it("only fades with reduce motion", () => {
    const frames = Object.values(paywallRailStyle(theme(true)).landing.animationName);
    for (const frame of frames) {
      expect(frame.transform).toEqual([{ translateY: 0 }, { rotate: "0deg" }]);
    }
    expect(frames[0]?.opacity).toBe(0);
  });

  it("is drawn, not a bundled photo, and silent to screen readers", () => {
    const rail = read("src/premium/paywall-rail.tsx");
    expect(rail).not.toMatch(/require\(|<Image|assets\//);
    expect(rail).toContain("accessibilityElementsHidden");
    expect(rail).toContain('importantForAccessibility="no-hide-descendants"');
  });

  // One Text would space its lines by the print face's tall line, far looser than the theme's.
  it("sets each line of the headline on its own, read as one heading", () => {
    const sheet = read("src/premium/paywall-sheet.tsx");
    expect(sheet).toContain('view.pitch.headline.split("\\n").map');
    expect(sheet).toMatch(/accessible\s+accessibilityRole="header"/);
  });

  it("tops the trial sheet, which shows no title above it", () => {
    const sheet = read("src/premium/paywall-sheet.tsx");
    expect(sheet).toContain("<PaywallRail");
    expect(sheet).toContain("titleHidden={view.pitch !== null}");
    expect(read("src/ui/sheet.tsx")).toContain("titleHidden ? null :");
  });
});

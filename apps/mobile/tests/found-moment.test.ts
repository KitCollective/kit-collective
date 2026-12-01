import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { claimFoundMoment, foundMomentKey, openingFoundMoment } from "@/wishlist/found-moment";
import { foundMomentStyle } from "@/wishlist/wish-match-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });
const still = buildTheme({ scheme: "light", reduceMotion: true });

describe("found-wish moment", () => {
  it("is owed for an unseen Match and plays once", () => {
    const key = foundMomentKey("wish-a", "jersey-a");
    expect(openingFoundMoment(key, true)).toBe("waiting");

    expect(claimFoundMoment(key)).toBe(true);

    expect(claimFoundMoment(key)).toBe(false);
    // A cached list still says unseen when the tab is opened again.
    expect(openingFoundMoment(key, true)).toBe("none");
  });

  it("is not owed for a Match that was seen before", () => {
    expect(openingFoundMoment(foundMomentKey("wish-b", "jersey-b"), false)).toBe("none");
  });

  it("counts a new jersey for the same wish as its own Match", () => {
    claimFoundMoment(foundMomentKey("wish-c", "first"));

    expect(openingFoundMoment(foundMomentKey("wish-c", "second"), true)).toBe("waiting");
  });

  it("goes from grey to colour over 600 ms while the underline draws", () => {
    const before = foundMomentStyle(theme, { phase: "waiting" });
    const after = foundMomentStyle(theme, { phase: "played" });

    expect(before.grey.mixBlendMode).toBe("saturation");
    expect([before.grey.opacity, after.grey.opacity]).toEqual([1, 0]);
    expect([before.underline.transform, after.underline.transform]).toEqual([
      [{ scaleX: 0 }],
      [{ scaleX: 1 }],
    ]);
    expect(after.duration).toBe(600);
  });

  it("shows the colour at once with reduced motion", () => {
    const style = foundMomentStyle(still, { phase: "waiting" });

    expect(style.grey.opacity).toBe(0);
    expect(style.underline.transform).toEqual([{ scaleX: 1 }]);
    expect(style.duration).toBe(0);
  });
});

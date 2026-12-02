import { describe, expect, it } from "vitest";
import { buttonLayoutStyles } from "../src/components/button-layout";
import { buildTheme } from "../src/kit-theme/theme";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("buttonLayoutStyles", () => {
  it("uses hug width with a hit-target min height and radius.lg", () => {
    const styles = buttonLayoutStyles(theme, "hug");

    expect(styles.minHeight).toBe(theme.size.hitTarget);
    expect(styles.borderRadius).toBe(theme.radius.lg);
    expect(styles.alignSelf).toBeUndefined();
    expect(styles.width).toBeUndefined();
  });

  it("uses fill width with the button height and full stretch", () => {
    const styles = buttonLayoutStyles(theme, "fill");

    expect(styles.minHeight).toBe(theme.size.button);
    expect(styles.borderRadius).toBe(theme.radius.lg);
    expect(styles.alignSelf).toBe("stretch");
    expect(styles.width).toBe("100%");
    expect(styles.paddingHorizontal).toBe(theme.space.lg);
  });
});

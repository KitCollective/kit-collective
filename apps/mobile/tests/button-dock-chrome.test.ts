import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const uiPath = join(__dirname, "../src/components/ui.tsx");
const confirmPath = join(__dirname, "../app/(capture)/confirm.tsx");
const consentPath = join(__dirname, "../app/(tabs)/profile/data-consent.tsx");

describe("Button dock chrome", () => {
  it("adds a fade variant alongside the default border dock", () => {
    const ui = readFileSync(uiPath, "utf8");

    expect(ui).toContain("variant?: ButtonDockVariant");
    expect(ui).toContain('"border" | "fade"');
    expect(ui).toContain('variant = "border"');
    expect(ui).toContain("BUTTON_DOCK_FADE_SCRIM_HEIGHT");
    expect(ui).toContain("BUTTON_DOCK_FADE_SCROLL_PADDING");
  });

  it("keeps Gem in a plain footer on Confirm, below the scrolling column", () => {
    const confirm = readFileSync(confirmPath, "utf8");

    expect(confirm).not.toContain("ButtonDock");
    expect(confirm.indexOf('testID="confirm-save"')).toBeGreaterThan(
      confirm.indexOf("</ScrollView>"),
    );
  });

  it("does not render Save-block helper text over Gem on the hub", () => {
    const confirm = readFileSync(confirmPath, "utf8");

    // The Data/Detaljer donuts + dashed capsules already surface what is missing;
    // no helper string sits over Gem. Save enablement (disabled prop) is unchanged.
    expect(confirm).not.toContain("dockHelper");
    expect(confirm).toContain("disabled={!saveEnabled}");
  });

  it("keeps the Data og samtykke actions docked below the list, without a fade", () => {
    const consent = readFileSync(consentPath, "utf8");

    expect(consent).toContain("<DockedBody");
    expect(consent).not.toContain('variant="fade"');
  });

  it("renders fade with reduce-motion-aware blur and a continuous canvas gradient", () => {
    const fadeScrim = readFileSync(join(__dirname, "../src/components/fade-scrim.tsx"), "utf8");
    const ui = readFileSync(uiPath, "utf8");

    expect(fadeScrim).toContain("theme.motion.reduced");
    expect(fadeScrim).toContain("BlurView");
    expect(fadeScrim).toContain("!reduceMotion");
    expect(fadeScrim).toContain("LinearGradient");
    expect(fadeScrim).toContain("theme.color.canvas");
    expect(fadeScrim).toContain("space.lg");
    expect(fadeScrim).not.toContain("space.lg * 2");
    expect(ui).toContain("FadeScrim");
    expect(ui).toContain('edge="bottom"');
  });

  it("keeps the hairline on border and omits it on fade", () => {
    const ui = readFileSync(uiPath, "utf8");

    const dock = ui.slice(
      ui.indexOf("export function ButtonDock"),
      ui.indexOf("type EmptyStateProps"),
    );
    const fadeBranch = dock.slice(
      dock.indexOf('if (variant === "fade")'),
      dock.indexOf("  return (\n    <View\n      style={[\n        content"),
    );
    const borderBranch = dock.slice(
      dock.indexOf("  return (\n    <View\n      style={[\n        content"),
    );

    expect(dock).toContain('variant === "fade"');
    expect(fadeBranch.length).toBeGreaterThan(0);
    expect(fadeBranch).not.toContain("borderTop");
    expect(borderBranch).toMatch(/borderTopWidth: 1/);
    expect(borderBranch).toContain("borderTopColor: theme.color.borderSubtle");
  });
});

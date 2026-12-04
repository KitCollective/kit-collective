import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../../src/locales";
import { PLACE_ORDER } from "../../src/navigation/place-swipe";

// Source-text test: the NativeTabs layout is a screen with no other seam.
const tabLayoutPath = join(__dirname, "../../app/(tabs)/_layout.tsx");
const iconPath = join(__dirname, "../../src/components/tab-bar-icon.tsx");
const brandDir = join(__dirname, "../../assets/brand");

function triggerOrder(layout: string): string[] {
  return [...layout.matchAll(/<NativeTabs\.Trigger\s+name="([^"]+)"/g)].map((m) => m[1] ?? "");
}

describe("Native tab bar (revision 2026-12-03)", () => {
  it("declares Søg · Indbakke · Samling · Ønsker · Profil, the same order as the swipe row", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");

    expect(layout).toContain("NativeTabs");
    expect(layout).not.toContain("FloatingTabBar");
    expect(triggerOrder(layout)).toEqual(["search", "inbox", "collection", "wishlist", "profile"]);
    expect(triggerOrder(layout)).toEqual([...PLACE_ORDER]);
    // NativeTabs would inset the first UIScrollView on focus. Outer overviews
    // do not use PagerView; keep the Trigger opt-out so lists stay manual.
    expect([...layout.matchAll(/disableAutomaticContentInsets/g)]).toHaveLength(5);
    expect([...layout.matchAll(/contentStyle=\{tabContentStyle\}/g)]).toHaveLength(5);
  });

  it("hides every label with the hidden prop and keeps the Danish name as the tab's label", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");
    const labels = [...layout.matchAll(/<NativeTabs\.Trigger\.Label([^>]*)>([^<]*)</g)];

    expect(labels).toHaveLength(5);
    for (const [, props = "", text = ""] of labels) {
      expect(props.trim()).toBe("hidden");
      expect(text.trim()).toMatch(/^\{copy\.navigation\.tabs\.\w+\}$/);
    }
    expect(copy.navigation.tabs).toMatchObject({
      search: "Søg",
      inbox: "Indbakke",
      collection: "Samling",
      wishlist: "Ønsker",
      profile: "Profil",
    });
  });

  it("draws each tab with its own template icon from assets/brand", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");
    const icon = readFileSync(iconPath, "utf8");

    for (const place of PLACE_ORDER) {
      expect(layout).toContain(
        `<NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.${place}} />`,
      );
      expect(icon).toContain(`require("../../assets/brand/kitcollective-tab-${place}.png")`);
      for (const suffix of ["", "@2x", "@3x"]) {
        expect(existsSync(join(brandDir, `kitcollective-tab-${place}${suffix}.png`))).toBe(true);
      }
    }
    // No Ionicons left in the bar.
    expect(icon).not.toContain("Ionicons");
  });

  it("holds back taps on the other tabs and hands them to the shown place's pager (rule 4)", () => {
    const layout = readFileSync(tabLayoutPath, "utf8");

    // Every Trigger gets the tap-motion props for its own place.
    expect([...layout.matchAll(/\{\.\.\.tapMotion\("(\w+)"\)\}/g)].map((m) => m[1])).toEqual([
      ...PLACE_ORDER,
    ]);
    // `disabled` is the native veto (iOS preventNativeSelection); the prevented
    // press arrives as tabPress with isPrevented and drives the pager.
    expect(layout).toContain("disabled: placeTabIntercepted(place, drivingPlace)");
    expect(layout).toContain("event.data.isPrevented");
    expect(layout).toContain("driveTap(place)");
  });
});

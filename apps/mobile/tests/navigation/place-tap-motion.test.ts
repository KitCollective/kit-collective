import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  placeFromTabName,
  placeScrollEdges,
  placeSwipeLockYields,
  placeTabIntercepted,
  placeTapLandingIndex,
  placeTapPageFrame,
  placeTapTransition,
} from "../../src/navigation/place-swipe";

// Rows: Søg 0 · Indbakke 1 · Samling 2 · Ønsker 3 · Profil 4.

describe("tap on a tab (Tab bar revision 2026-12-03, rule 4)", () => {
  it("does nothing for a tap on the place already shown", () => {
    expect(placeTapTransition(2, 2, false)).toBeNull();
    expect(placeTapTransition(2, 9, false)).toBeNull();
  });

  it("slides one place like a swipe: the row lands on the neighbour, no page is moved", () => {
    const right = placeTapTransition(2, 3, false);
    expect(right).toEqual({ from: 2, to: 3, mode: "slide" });
    expect(placeTapLandingIndex(right)).toBe(3);
    for (let page = 0; page < 5; page += 1) {
      expect(placeTapPageFrame(page, right, 0.5)).toEqual({ offsetPages: 0, opacity: 1 });
    }
  });

  it("slides a jump straight to the target: the target stands in next door, the places between are not shown", () => {
    // Søg → Samling.
    const jump = placeTapTransition(0, 2, false);
    expect(placeTapLandingIndex(jump)).toBe(1);
    expect(placeTapPageFrame(2, jump, 0)).toEqual({ offsetPages: -1, opacity: 1 });
    expect(placeTapPageFrame(1, jump, 0)).toEqual({ offsetPages: 0, opacity: 0 });
    expect(placeTapPageFrame(0, jump, 0)).toEqual({ offsetPages: 0, opacity: 1 });

    // Profil → Indbakke, the other way.
    const back = placeTapTransition(4, 1, false);
    expect(placeTapLandingIndex(back)).toBe(3);
    expect(placeTapPageFrame(1, back, 0)).toEqual({ offsetPages: 2, opacity: 1 });
    expect(placeTapPageFrame(2, back, 0)).toEqual({ offsetPages: 0, opacity: 0 });
    expect(placeTapPageFrame(3, back, 0)).toEqual({ offsetPages: 0, opacity: 0 });
    expect(placeTapPageFrame(4, back, 0)).toEqual({ offsetPages: 0, opacity: 1 });
  });

  it("cross-fades in place with reduced motion: no travel, the upper page carries the fade", () => {
    const up = placeTapTransition(0, 2, true);
    expect(up).toEqual({ from: 0, to: 2, mode: "fade" });
    expect(placeTapLandingIndex(up)).toBe(0);
    // The target is drawn over the current page and fades in.
    expect(placeTapPageFrame(2, up, 0)).toEqual({ offsetPages: -2, opacity: 0 });
    expect(placeTapPageFrame(2, up, 0.25)).toEqual({ offsetPages: -2, opacity: 0.25 });
    expect(placeTapPageFrame(0, up, 0.25)).toEqual({ offsetPages: 0, opacity: 1 });

    // The target is drawn under the current page, so the current page fades out.
    const down = placeTapTransition(3, 1, true);
    expect(placeTapPageFrame(1, down, 0.25)).toEqual({ offsetPages: 2, opacity: 1 });
    expect(placeTapPageFrame(3, down, 0.25)).toEqual({ offsetPages: 0, opacity: 0.75 });
  });

  it("leaves every page in its slot when no tap is running", () => {
    expect(placeTapLandingIndex(null)).toBeNull();
    expect(placeTapPageFrame(3, null, 0)).toEqual({ offsetPages: 0, opacity: 1 });
  });

  it("intercepts only the other tabs while a place pager drives the tap", () => {
    expect(placeFromTabName("collection")).toBe("collection");
    expect(placeFromTabName("collection-x1")).toBeNull();
    // No focused pager (drill, wide, web): every tap stays native.
    expect(placeTabIntercepted("search", null)).toBe(false);
    // Re-tap of the place shown stays native (pop to top, scroll to top).
    expect(placeTabIntercepted("collection", "collection")).toBe(false);
    expect(placeTabIntercepted("search", "collection")).toBe(true);
  });
});

describe("swipe lock (Tab bar revision 2026-12-03, rule 5)", () => {
  it("knows where sideways content stands", () => {
    expect(placeScrollEdges(0, 900, 390)).toEqual({ atStart: true, atEnd: false });
    expect(placeScrollEdges(200, 900, 390)).toEqual({ atStart: false, atEnd: false });
    expect(placeScrollEdges(509.6, 900, 390)).toEqual({ atStart: false, atEnd: true });
    // Content narrower than its window is at both edges.
    expect(placeScrollEdges(0, 300, 390)).toEqual({ atStart: true, atEnd: true });
  });

  it("lets the tab swipe start anywhere that is not sideways content", () => {
    expect(placeSwipeLockYields(-40, false, false, false)).toBe(true);
    expect(placeSwipeLockYields(40, false, false, false)).toBe(true);
  });

  it("keeps a swipe on sideways content until that content is at its edge in the finger's direction", () => {
    // Finger to the left scrolls the content toward its end.
    expect(placeSwipeLockYields(-40, true, true, false)).toBe(false);
    expect(placeSwipeLockYields(-40, true, false, true)).toBe(true);
    // Finger to the right scrolls toward its start.
    expect(placeSwipeLockYields(40, true, false, true)).toBe(false);
    expect(placeSwipeLockYields(40, true, true, false)).toBe(true);
    expect(placeSwipeLockYields(0, true, true, true)).toBe(false);
  });
});

describe("sideways rows on the place homes", () => {
  // Source-text test: these rows are wiring with no other seam.
  it.each([
    "src/collection/crest-filter-bar.tsx",
    "src/collection/side-chip.tsx",
    "src/collection/jersey-rail.tsx",
    "src/search/team-row.tsx",
  ])("%s scrolls through SwipeLockedScrollView, not a bare horizontal ScrollView", (file) => {
    const source = readFileSync(join(__dirname, "../..", file), "utf8");
    expect(source).toContain("<SwipeLockedScrollView");
    expect(source).not.toMatch(/<ScrollView[^>]*\bhorizontal\b/);
  });
});

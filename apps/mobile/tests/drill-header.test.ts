import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { drillHeaderTitle, screenHeaderStyle } from "@/ui/screen-header-style";

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const light = buildTheme({ scheme: "light", reduceMotion: false });

// docs/design-system.md → Trøjerummet 5 → Revision 2026-12-03 · Opstramning, part 1.
describe("DrillHeader: back, crest and title share one row", () => {
  it("keeps a plain sub-page title in the heading role", () => {
    expect(drillHeaderTitle({ hasMark: false, hasCaption: false })).toEqual({
      variant: "heading",
      numberOfLines: 2,
    });
  });

  it("gives a page about a side or a collector the print title, wrapping instead of shrinking", () => {
    // Large text, rule 4: a title wraps onto a second line; it is not fitted to one.
    const page = { variant: "screenTitleSm", numberOfLines: 2 };
    expect(drillHeaderTitle({ hasMark: true, hasCaption: false })).toEqual(page);
    expect(drillHeaderTitle({ hasMark: false, hasCaption: true })).toEqual(page);
  });

  it("sets the crest and the title side by side on the back button's row", () => {
    const style = screenHeaderStyle(light);
    expect(style.drill.flexDirection).toBe("row");
    // Top-aligned, so the back button stays on the title's first line when it wraps.
    expect(style.drill.alignItems).toBe("flex-start");
    // Board "Opstramning · Søg · Landshold · Danmark": back at the screen's inset, 12 to the crest.
    expect(style.drill.paddingHorizontal).toBe(light.space.lg);
    expect(style.drill.gap).toBe(light.space.md);
    expect(style.drillIdentity).toMatchObject({
      flex: 1,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: light.space.md,
    });
  });

  it("lets the title shrink beside the crest instead of pushing it off the row", () => {
    expect(screenHeaderStyle(light).drillTitle).toEqual({ flex: 1 });
  });
});

describe("sub-pages use the one row", () => {
  it("puts a catalog drill's crest, name and count line in the DrillHeader", () => {
    const source = read("src/search/catalog-drill-screen.tsx");
    expect(source).not.toMatch(/<DrillHeader\s+title=""/);
    expect(source).toMatch(/<DrillHeader[\s\S]*?mark=\{/);
    expect(source).toMatch(/<DrillHeader[\s\S]*?caption=\{/);
    expect(source).toContain('size="lg"');
    expect(source).not.toContain('size="xl"');
  });

  it("puts the collector's handle and line in the peer profile's DrillHeader", () => {
    const source = read("app/(tabs)/search/peer/[handle].tsx");
    expect(source).not.toMatch(/<DrillHeader\s+title=""/);
    expect(source).not.toContain("<PageIdentity");
  });

  it("titles the foreign jersey's loading and not-found states", () => {
    expect(read("app/(tabs)/search/[jerseyId].tsx")).not.toMatch(/<DrillHeader\s+title=""/);
  });

  it("leaves the club page's crest and count line to the header, not a block under it", () => {
    const side = read("src/search/side-page.tsx");
    expect(side).not.toContain("<PageIdentity");
    expect(side).not.toContain("<Crest");
    expect(read("src/search/catalog-drill-screen.tsx")).toContain(
      'captionTestID={isSide ? "side-page-count"',
    );
  });

  it("sets Vælg sæson's crest and side name on its close row", () => {
    const picker = read("src/components/season-picker-overlay.tsx");
    // The crest also gets the side's mark (polish slice 7); the name and size stay.
    expect(picker).toMatch(
      /titleMark=\{\s*sideName \? \(?\s*<Crest\b[^>]*\bname=\{sideName\}[^>]*\bsize="lg"/,
    );
    expect(picker).toContain("titleCaption={sideName}");
    expect(picker).not.toContain('variant="title"');
    const modal = read("src/components/catalog-picker-modal.tsx");
    expect(modal).toMatch(/<DrillHeader[\s\S]*?mark=\{titleMark\}[\s\S]*?caption=\{titleCaption\}/);
  });

  it("keeps one DrillHeader in the app", () => {
    expect(read("src/components/profile-ui.tsx")).not.toContain("function DrillHeader");
  });
});

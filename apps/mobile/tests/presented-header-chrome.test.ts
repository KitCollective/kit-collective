import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "../src/kit-theme/theme";
import { presentedHeaderStyle, presentedTitleStyle } from "../src/ui/presented-header-style";

// Source-text checks: these screens are wiring with no seam to call. The row's own layout is
// checked through its style function.
const read = (path: string): string => readFileSync(join(__dirname, "..", path), "utf8");

/** Screens presented over the tabs that stacked the close button above `screenTitle`. */
const presented = [
  "app/(capture)/overview.tsx",
  "app/(capture)/check.tsx",
  "app/(capture)/piles.tsx",
  "src/capture/pick-photos-screen.tsx",
  "src/capture/offline-photos-screen.tsx",
  "src/capture/upload-failed-screen.tsx",
  "src/capture/camera-denied-screen.tsx",
  "src/components/capture-overview-header.tsx",
  "src/components/facet-picker-overlay.tsx",
];

describe("presented-over top row (Opstramning rule 1)", () => {
  it.each(presented)("%s puts close, title and its one action in PresentedHeader", (path) => {
    const source = read(path);

    expect(source).toContain("<PresentedHeader");
    // No second title row under the button.
    expect(source).not.toContain('variant="screenTitle"');
    expect(source).not.toMatch(/<IconButton[^>]*icon="(close|chevron-back|arrow-back)"/s);
  });

  it("renders the button soft, the title as one fitted header line and the action compact", () => {
    const source = read("src/ui/presented-header.tsx");

    expect(source).toMatch(/<IconButton\s+variant="soft"/);
    expect(source).toMatch(
      /accessibilityRole="header"\s+numberOfLines=\{1\}\s+adjustsFontSizeToFit\s+maxFontSizeMultiplier=\{maxScaleOf\("screenTitle"\)\}/,
    );
    expect(source).toContain('<Button size="compact" {...action} />');
    // The button comes first, the action last.
    expect(source.indexOf("<IconButton")).toBeLessThan(
      source.indexOf("{largeText ? null : actionButton}"),
    );
  });

  it("moves the action to a line of its own with large text (Large text, rule 6)", () => {
    const source = read("src/ui/presented-header.tsx");

    expect(source).toContain("{largeText ? null : actionButton}");
    expect(source).toContain("<View style={style.wrappedAction}>{actionButton}</View>");
  });

  it("keeps the fitted title's capitals centred: the printed face's natural line, margins equal", () => {
    const theme = buildTheme({ scheme: "light", reduceMotion: false });
    const title = presentedTitleStyle(theme, true);
    const role = theme.type.screenTitle;

    expect(title.fontFamily).toBe(role.fontFamily);
    expect(title.fontSize).toBe(role.fontSize);
    expect(title.textTransform).toBe("uppercase");
    expect(title.lineHeight).toBeUndefined();
    expect(title.marginTop).toBeUndefined();
    expect(title.marginBottom).toBeUndefined();
    // The natural line less the overhang on both sides is the role's own height.
    const natural = Math.ceil(role.fontSize * 1.574);
    expect(natural + 2 * Number(title.marginVertical)).toBe(role.lineHeight);
  });

  it("falls back to the system face's own style when the brand faces did not load", () => {
    const theme = buildTheme({ scheme: "light", reduceMotion: false });

    expect(presentedTitleStyle(theme, false).lineHeight).toBe(theme.type.screenTitle.lineHeight);
  });

  it("lays the row out from theme space, with the title taking the room between", () => {
    const theme = buildTheme({ scheme: "light", reduceMotion: false });
    const style = presentedHeaderStyle(theme);

    expect(style.row).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    });
    expect(style.title).toEqual({ flex: 1, minWidth: 0 });
  });

  it("replaces the overview header's hand-built Pressable", () => {
    expect(read("src/components/capture-overview-header.tsx")).not.toContain("Pressable");
  });

  it("puts Vælg fotos' camera in the row as a soft round button and drops the count (2026-12-04)", () => {
    const source = read("src/capture/pick-photos-screen.tsx");
    const header = read("src/ui/presented-header.tsx");

    expect(source).toMatch(
      /iconAction=\{\{\s+icon: "camera-outline",\s+label: copy\.capture\.pick\.camera/,
    );
    expect(source).not.toContain("copy.capture.pick.count");
    expect(source).toMatch(/<Inline[^>]*\bwrap>/);
    expect(header).toContain('{iconAction ? <IconButton variant="soft" {...iconAction} /> : null}');
  });

  it("keeps the Ét flow stage header as the locked exception", () => {
    expect(read("src/capture/stage-header.tsx")).not.toContain("PresentedHeader");
  });
});

describe("one round button for back and close", () => {
  it.each([
    "src/inbox/conversation-chrome.tsx",
    "app/(tabs)/profile/se-som-andre.tsx",
    "src/search/foreign-jersey-photos.tsx",
    "src/first-session/code-screen.tsx",
  ])("%s uses IconButton soft for back and close", (path) => {
    const buttons = read(path).match(/<IconButton[\s\S]*?\/>/g) ?? [];
    const leaving = buttons.filter((button) =>
      /icon="(close|chevron-back|arrow-back)"/.test(button),
    );

    expect(leaving.length).toBeGreaterThan(0);
    for (const button of leaving) {
      expect(button).toContain('variant="soft"');
    }
  });

  it("closes the foreign jersey, a full-screen modal, with a cross", () => {
    const source = read("src/search/foreign-jersey-photos.tsx");
    const back = source.slice(0, source.indexOf('testID="jersey-detail-back"'));

    expect(back.slice(back.lastIndexOf("<IconButton"))).toContain('icon="close"');
  });

  it("drops the facet overlay's arrow back, which did what its close did", () => {
    const source = read("src/components/facet-picker-overlay.tsx");

    expect(source).not.toContain("arrow-back");
    expect(source).not.toContain('from "@/components/ui"');
  });

  it("moves the code screen's back to the top row, before the title", () => {
    const source = read("src/first-session/code-screen.tsx");

    expect(source.indexOf('testID="code-back"')).toBeLessThan(
      source.indexOf('testID="code-title"'),
    );
    expect(source.indexOf('testID="code-back"')).toBeLessThan(
      source.indexOf('testID="code-input"'),
    );
  });
});

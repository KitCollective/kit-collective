import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { firstLineSlots } from "@/ui/screen-header-style";
import { BIG_ROLE_MAX_SCALE, firstLineMiddle, textStyle } from "@/ui/text-style";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
const theme = buildTheme({ scheme: "light", reduceMotion: false });

// docs/design-system.md → Trøjerummet 7, Large text rule 4: titles wrap; the round button of
// Revision 2026-12-03 · Opstramning part 1 stays on the title's first line.
describe("a top row's buttons sit on the title's first line", () => {
  it("finds the middle of a heading's first line at half its scaled line", () => {
    const line = theme.type.heading.lineHeight;
    expect(firstLineMiddle(theme, { variant: "heading", fontScale: 1 })).toBe(line / 2);
    // heading scales in full.
    expect(firstLineMiddle(theme, { variant: "heading", fontScale: 2 })).toBe(line);
  });

  it("finds the middle of the printed capitals at the role's own middle at the usual size", () => {
    const role = theme.type.screenTitle;
    const middle = firstLineMiddle(theme, { variant: "screenTitle", fontScale: 1 });
    expect(Math.abs(middle - role.lineHeight / 2)).toBeLessThan(1);
  });

  it("follows a capped role only up to its cap", () => {
    const capped = firstLineMiddle(theme, {
      variant: "screenTitle",
      fontScale: BIG_ROLE_MAX_SCALE,
    });
    expect(firstLineMiddle(theme, { variant: "screenTitle", fontScale: 3 })).toBe(capped);
    expect(capped).toBeGreaterThan(
      firstLineMiddle(theme, { variant: "screenTitle", fontScale: 1 }),
    );
  });

  it("uses the system face's line when the brand faces did not load", () => {
    const style = textStyle(theme, { variant: "screenTitle", fontsEnabled: false });
    expect(
      firstLineMiddle(theme, { variant: "screenTitle", fontScale: 1, fontsEnabled: false }),
    ).toBe(style.lineHeight / 2);
  });

  it("centres a 44 button on a short line by moving the title down, not the button", () => {
    const middle = theme.type.heading.lineHeight / 2;
    const slots = firstLineSlots(theme, middle);
    expect(slots.slot).toEqual({ minHeight: theme.size.hitTarget, justifyContent: "center" });
    // Both middles meet: the button's at half the slot, the title's line at offset + middle.
    expect(slots.title.paddingTop + middle).toBe(theme.size.hitTarget / 2);
  });

  it("grows the slot with a tall line so the button follows the first line down", () => {
    const middle = 40;
    const slots = firstLineSlots(theme, middle);
    expect(slots.slot.minHeight).toBe(80);
    expect(slots.title.paddingTop).toBe(0);
  });

  it.each(["src/ui/screen-header.tsx", "src/ui/presented-header.tsx"])(
    "%s lets titles wrap instead of fitting them to one line",
    (path) => {
      const source = read(path);
      expect(source).not.toContain("adjustsFontSizeToFit");
      expect(source).toContain("useFirstLineSlots(");
    },
  );
});

describe("audit 2026-12-04: top rows", () => {
  it("puts Se som andre's back, avatar and handle on one DrillHeader row", () => {
    const source = read("app/(tabs)/profile/se-som-andre.tsx");
    expect(source).toMatch(/<DrillHeader[\s\S]*?mark=\{[\s\S]*?<Avatar/);
    expect(source).not.toContain("<ProfileIdentity");
    expect(source).not.toContain("<IconButton");
  });

  it("gives the jersey photo's buttons the soft look", () => {
    for (const path of [
      "src/jersey-detail/jersey-page.tsx",
      "src/search/foreign-jersey-photos.tsx",
    ]) {
      const source = read(path);
      expect(source).not.toContain("onPhoto");
      for (const button of source.match(/<IconButton[\s\S]*?\/>/g) ?? []) {
        expect(button).toContain('variant="soft"');
      }
    }
  });

  it("closes the foreign jersey's loading and not-found states with a cross", () => {
    const source = read("app/(tabs)/search/[jerseyId].tsx");
    expect(source).toContain("<PresentedHeader");
    expect(source).not.toContain("<DrillHeader");
  });

  it("keeps the conversation's back on the top row while loading or failed", () => {
    const source = read("src/inbox/conversation-chrome.tsx");
    const status = source.slice(source.indexOf("export function ConversationStatus"));
    expect(status.indexOf('testID="conversation-back"')).toBeLessThan(status.indexOf("{message"));
  });

  it("gives Detaljer a back on its title row", () => {
    const source = read("src/components/confirm-details-screen.tsx");
    expect(source).toMatch(/<DrillHeader\s+title=\{copy\.capture\.details\.title\}/);
    expect(source).not.toContain('variant="screenTitle"');
  });

  it("replaces the camera's hand-built close with the soft round button", () => {
    const source = read("src/capture/CaptureCameraSession.tsx");
    expect(source).toMatch(/<IconButton\s+variant="soft"\s+icon="close"/);
    expect(source).not.toContain('name="close"');
  });

  it("closes Tjek and Flyt fotos with a cross, as screens presented over the tabs", () => {
    for (const path of ["app/(capture)/check.tsx", "app/(capture)/piles.tsx"]) {
      const source = read(path);
      expect(source).not.toContain("closeIcon=");
      expect(source).toContain("closeLabel={copy.capture.common.close}");
    }
  });

  it("makes Tjek's retry a compact pill (Revision 2026-12-02, rule 3)", () => {
    const source = read("app/(capture)/check.tsx");
    expect(source).toMatch(
      /<Button\s+size="compact"\s+icon="refresh"\s+label=\{copy\.capture\.seasonCheck\.retry\}/,
    );
    expect(source).not.toContain('variant="text"');
  });
});

describe("first-session jersey details joins the top-row rule (Nicklas, 2026-12-04)", () => {
  const source = read("src/first-session/jersey-details-screen.tsx");

  it("titles the screen in a PresentedHeader with no close, as saving is its one way on", () => {
    expect(source).toMatch(
      /<PresentedHeader title=\{copy\.firstSession\.jerseyDetails\.title\} \/>/,
    );
    expect(source).not.toContain('<Text variant="title">{copy.firstSession.jerseyDetails.title}');
  });

  it("makes Flere detaljer and Flere trøjer compact pills, not hand-built text buttons", () => {
    expect(source).not.toContain("<Pressable");
    expect(source).toMatch(
      /size="compact"[\s\S]*?label=\{copy\.firstSession\.jerseyDetails\.moreDetails\}/,
    );
    expect(source).toMatch(
      /size="compact"[\s\S]*?label=\{copy\.firstSession\.jerseyDetails\.moreJerseys\}/,
    );
  });

  it("lets PresentedHeader leave out the close only together with its label", () => {
    const header = read("src/ui/presented-header.tsx");
    expect(header).toContain("{onClose ? (");
    expect(header).toContain("onClose?: undefined; closeLabel?: undefined");
  });
});

import { describe, expect, it } from "vitest";
import {
  draftResumeLabel,
  draftResumeRowStyle,
  draftResumeTarget,
} from "@/collection/draft-resume-row-style";
import { buildTheme } from "@/kit-theme/theme";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });

const row = {
  sessionId: "session-1",
  title: "3 trøjer mangler",
  caption: "Fra i går, 4 løse fotos",
  pill: "Fortsæt" as const,
  thumbUris: [],
};

describe("resuming a parked capture", () => {
  it("opens the overview of that session", () => {
    expect(draftResumeTarget(row)).toEqual({
      pathname: "/(capture)/overview",
      params: { sessionId: "session-1" },
    });
  });

  it("says what is waiting and what a press does", () => {
    expect(draftResumeLabel(row)).toBe("3 trøjer mangler. Fra i går, 4 løse fotos. Fortsæt");
  });
});

describe("draftResumeRowStyle", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("is a quiet row with the action on a surface pill (%s)", (_name, theme) => {
    const style = draftResumeRowStyle(theme);
    expect(style.row.backgroundColor).toBe(theme.color.fillSecondary);
    expect(style.pill.backgroundColor).toBe(theme.color.surface);
    expect(style.row.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("stacks the thumbs with the first on top", () => {
    const style = draftResumeRowStyle(light);
    expect(style.thumb.marginLeft).toBeLessThan(0);
    expect(style.thumb.width).toBe(light.size.crest.lg);
  });
});

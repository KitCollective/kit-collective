import { describe, expect, it } from "vitest";
import {
  draftResumeLabel,
  draftResumeRowStyle,
  draftResumeTarget,
  unfinishedLine,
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
  missingCount: 3,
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

describe("the line after a hang-up", () => {
  it("names the unfinished jerseys in one line and opens the same overview", () => {
    expect(unfinishedLine(row)).toEqual({
      text: "3 mangler · gør dem færdige",
      label: "3 trøjer mangler. Gør dem færdige",
    });
    expect(unfinishedLine({ ...row, missingCount: 1 })?.label).toBe(
      "1 trøje mangler. Gør den færdig",
    );
  });

  it("leaves loose photos alone to the parked row", () => {
    expect(unfinishedLine({ ...row, missingCount: 0 })).toBeNull();
  });

  it("is a quiet line, tall enough to tap", () => {
    const style = draftResumeRowStyle(light);
    expect(style.line.minHeight).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(style.line).not.toHaveProperty("backgroundColor");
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

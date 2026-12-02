import { describe, expect, it } from "vitest";
import { buildTheme } from "@/kit-theme/theme";
import { jerseyGridStyle } from "@/search/jersey-grid-style";
import { searchFieldStyle } from "@/search/search-field-style";
import { searchRowStyle } from "@/search/search-row-style";
import { teamRowStyle } from "@/search/team-row-style";
import { inRows } from "@/ui/large-text";

const light = buildTheme({ scheme: "light", reduceMotion: false });
const dark = buildTheme({ scheme: "dark", reduceMotion: false });
const both = [
  ["light", light],
  ["dark", dark],
] as const;

describe("searchFieldStyle", () => {
  it.each(both)("is a quiet block at rest and a pill while searching (%s)", (_name, theme) => {
    const rest = searchFieldStyle(theme, { active: false });
    const active = searchFieldStyle(theme, { active: true });

    expect(rest.field.backgroundColor).toBe(theme.color.fillSecondary);
    expect(rest.field.minHeight).toBe(52);
    expect(rest.field.borderRadius).toBe(theme.radius.lg);
    expect(active.field.minHeight).toBe(48);
    expect(active.field.borderRadius).toBe(theme.radius.pill);
    expect(rest.field).not.toHaveProperty("borderWidth");
    expect(rest.field).not.toHaveProperty("height");
  });
});

describe("teamRowStyle", () => {
  it("is a hit target with no box around the mark", () => {
    const { team } = teamRowStyle(light);

    expect(team.minWidth).toBeGreaterThanOrEqual(light.size.hitTarget);
    expect(team).not.toHaveProperty("backgroundColor");
    expect(team).not.toHaveProperty("borderWidth");
  });
});

describe("searchRowStyle", () => {
  it.each(both)("is 64 high with a 44 leading slot and a hairline (%s)", (_name, theme) => {
    const style = searchRowStyle(theme);

    expect(style.row.minHeight).toBe(64);
    expect(style.leading.width).toBe(44);
    expect(style.row.borderBottomColor).toBe(theme.color.borderSubtle);
    expect(style.box.backgroundColor).toBe(theme.color.fillSecondary);
  });
});

describe("jersey grid", () => {
  it("lays two tiles side by side with the screen's inset", () => {
    const style = jerseyGridStyle(light);

    expect(style.row.flexDirection).toBe("row");
    expect(style.cell.flex).toBe(1);
    expect(style.grid.paddingHorizontal).toBe(light.space.lg);
  });

  it("cuts the tiles into rows in order and leaves a short last row alone", () => {
    expect(inRows(["a", "b", "c"], 2)).toEqual([["a", "b"], ["c"]]);
    expect(inRows([], 2)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { TILE_STATUSES } from "@/collection/collection-view-model";
import { buildTheme } from "@/kit-theme/theme";
import { jerseyTileBadge, jerseyTileStyle, TILE_PILL_TONES } from "@/ui/jersey-tile-style";

const theme = buildTheme({ scheme: "light", reduceMotion: false });

describe("jersey tile pill", () => {
  it("sets Ny on fill.primary and every other pill on attention", () => {
    expect(jerseyTileBadge({ pill: "Ny", pillTone: "primary" })).toEqual({
      kind: "pill",
      label: "Ny",
      tone: "primary",
    });
    expect(jerseyTileBadge({ pill: "2 bud" })).toMatchObject({ tone: "attention" });
    expect(jerseyTileStyle(theme).primaryPill.backgroundColor).toBe(theme.color.fillPrimary);
  });

  it("shows the pill over the lock, and the lock alone when there is no pill", () => {
    expect(jerseyTileBadge({ pill: "Ny", pillTone: "primary", isPrivate: true })?.kind).toBe(
      "pill",
    );
    expect(jerseyTileBadge({ isPrivate: true })).toEqual({ kind: "lock" });
    expect(jerseyTileBadge({})).toBeNull();
  });

  it("has the lock's tone for every status a tile can carry", () => {
    expect(TILE_STATUSES.map((kind) => [kind, TILE_PILL_TONES[kind]])).toEqual([
      ["new", "primary"],
      ["bids", "attention"],
      ["missingSeason", "attention"],
      ["missingSide", "attention"],
    ]);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyWishlistCriteria } from "../src/components/wishlist-sheet-logic";
import { buildWishPreviewKey, resolveWishMatchRow } from "../src/wishlist/wishlist-match-preview";

const CLUB = "550e8400-e29b-41d4-a716-446655440000";
const JERSEY_A = "550e8400-e29b-41d4-a716-446655440001";
const JERSEY_B = "550e8400-e29b-41d4-a716-446655440002";

const clubCriteria = { ...emptyWishlistCriteria(), club: { id: CLUB, label: "FCK" } };

function loaded(matchCount: number, jerseyIds: string[]) {
  return {
    key: buildWishPreviewKey(clubCriteria) ?? "",
    preview: {
      matchCount,
      matches: jerseyIds.map((jerseyId) => ({ jerseyId, thumbUrl: `/photos/${jerseyId}` })),
    },
  };
}

describe("wish form match row", () => {
  it("asks for nothing until one facet is set", () => {
    expect(buildWishPreviewKey(emptyWishlistCriteria())).toBeNull();
  });

  it("asks as soon as a size alone is set", () => {
    expect(buildWishPreviewKey({ ...emptyWishlistCriteria(), size: "m" })).toBe('{"size":"m"}');
  });

  it("shows the count and the thumbs", () => {
    expect(resolveWishMatchRow(clubCriteria, loaded(7, [JERSEY_A, JERSEY_B]))).toEqual({
      label: "7 trøjer matcher lige nu",
      thumbs: [
        { jerseyId: JERSEY_A, thumbUrl: `/photos/${JERSEY_A}` },
        { jerseyId: JERSEY_B, thumbUrl: `/photos/${JERSEY_B}` },
      ],
    });
  });

  it("says one jersey in the singular", () => {
    expect(resolveWishMatchRow(clubCriteria, loaded(1, [JERSEY_A]))?.label).toBe(
      "1 trøje matcher lige nu",
    );
  });

  it("says none match, without thumbs", () => {
    expect(resolveWishMatchRow(clubCriteria, loaded(0, []))).toEqual({
      label: "Ingen matcher lige nu",
      thumbs: [],
    });
  });

  it("hides until the answer for the criteria on screen has arrived", () => {
    expect(resolveWishMatchRow(clubCriteria, null)).toBeNull();
    expect(resolveWishMatchRow({ ...clubCriteria, size: "m" }, loaded(7, []))).toBeNull();
    expect(resolveWishMatchRow(emptyWishlistCriteria(), loaded(7, []))).toBeNull();
  });
});

// The client reaches expo-constants through ./config, which vitest cannot load, so the wiring is
// read as source. The endpoint itself is tested through HTTP in apps/api.
describe("wish form preview wiring", () => {
  it("posts the criteria to the preview endpoint and renders the row on the form", () => {
    const client = readFileSync(join(__dirname, "../src/api/wishlist.ts"), "utf8");
    const screen = readFileSync(join(__dirname, "../src/wishlist/wish-form-screen.tsx"), "utf8");

    expect(client).toContain('requestJson("/v1/wishlist/matches/preview"');
    expect(screen).toContain("previewWishlistMatches(accessToken");
    expect(screen).toContain("<MatchRow row={matchRow}");
  });
});

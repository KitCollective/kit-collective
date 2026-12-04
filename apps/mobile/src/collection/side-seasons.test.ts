import type { WishlistEntry } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import { loadSideSeasons, wishedSeasonIds } from "@/collection/side-seasons";

const FCK = { kind: "club" as const, id: "club-f" };
const DENMARK = { kind: "nationalTeam" as const, id: "nt-dk" };
const SEASONS = [{ id: "s-2011", label: "2011/12" }];

describe("loadSideSeasons", () => {
  it("returns the side's season list from the catalog", async () => {
    const fetchSeasons = vi.fn().mockResolvedValue({ seasons: SEASONS });

    await expect(loadSideSeasons(DENMARK, fetchSeasons)).resolves.toEqual(SEASONS);
    expect(fetchSeasons).toHaveBeenCalledWith("nt-dk");
  });

  it("is null, hiding the seasons block, when the side has no season master data", async () => {
    const fetchSeasons = vi.fn().mockResolvedValue({ seasons: [] });

    await expect(loadSideSeasons(FCK, fetchSeasons)).resolves.toBeNull();
  });

  it("is null when the fetch fails, so no wrong missing seasons are shown", async () => {
    const fetchSeasons = vi.fn().mockRejectedValue(new Error("offline"));

    await expect(loadSideSeasons(FCK, fetchSeasons)).resolves.toBeNull();
  });

  it("is null without a side, and asks nothing", async () => {
    const fetchSeasons = vi.fn();

    await expect(loadSideSeasons(null, fetchSeasons)).resolves.toBeNull();
    expect(fetchSeasons).not.toHaveBeenCalled();
  });
});

function wish(overrides: Partial<WishlistEntry>): WishlistEntry {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Ønske",
    meta: "",
    clubId: null,
    clubLabel: null,
    nationalTeamId: null,
    nationalTeamLabel: null,
    seasonId: null,
    seasonLabel: null,
    type: null,
    typeLabel: null,
    size: null,
    sizeLabel: null,
    matches: [],
    matchCount: 0,
    unseenCount: 0,
    ...overrides,
  };
}

describe("wishedSeasonIds", () => {
  it("collects the side's wished seasons for a home or any-type jersey", () => {
    const entries = [
      wish({ clubId: "club-f", seasonId: "s-1", type: "home" }),
      wish({ clubId: "club-f", seasonId: "s-2", type: null }),
      wish({ clubId: "club-f", seasonId: "s-3", type: "away" }),
      wish({ clubId: "club-f", seasonId: null }),
      wish({ clubId: "club-other", seasonId: "s-4" }),
      wish({ nationalTeamId: "club-f", seasonId: "s-5" }),
    ];

    expect([...wishedSeasonIds(entries, FCK)]).toEqual(["s-1", "s-2"]);
  });

  it("matches a national team by its own id", () => {
    const entries = [wish({ nationalTeamId: "nt-dk", seasonId: "s-1" })];

    expect([...wishedSeasonIds(entries, DENMARK)]).toEqual(["s-1"]);
  });
});

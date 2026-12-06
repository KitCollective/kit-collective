import type { CollectionJersey } from "@kit/api-contract";
import { afterEach, describe, expect, it } from "vitest";
import { buildSidePage, sideWish } from "@/collection/side-page-model";
import { setLocale } from "@/locales";

let counter = 0;

function jersey(overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  counter += 1;
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
  return {
    id,
    clubId: FCK.clubId,
    nationalTeamId: null,
    seasonId: "s-2011",
    countryId: "country-1",
    leagueId: null,
    catalogKitId: null,
    type: "home",
    size: "m",
    condition: 7,
    countryLabel: "Danmark",
    leagueLabel: null,
    clubLabel: FCK.clubLabel,
    nationalTeamLabel: null,
    seasonLabel: "2011/12",
    squadPlayers: [],
    photos: [],
    biddingEnabled: false,
    private: false,
    ...overrides,
  };
}

const FCK = { clubId: "club-f", clubLabel: "F.C. København" };
const AGF = { clubId: "club-g", clubLabel: "AGF" };
const DENMARK = {
  clubId: null,
  clubLabel: null,
  nationalTeamId: "nt-dk",
  nationalTeamLabel: "Danmark",
};

/** As the catalog returns them: latest season first. */
const FCK_SEASONS = [
  { id: "s-2013", label: "2013/14" },
  { id: "s-2012", label: "2012/13" },
  { id: "s-2011", label: "2011/12" },
  { id: "s-2010", label: "2010/11" },
];

afterEach(() => {
  setLocale("da");
});

describe("buildSidePage", () => {
  it("shows only the side's own jerseys, newest (API order) first", () => {
    const newest = jersey({ seasonId: "s-2013", seasonLabel: "2013/14" });
    const other = jersey(AGF);
    const older = jersey({ seasonId: "s-2010", seasonLabel: "2010/11" });

    const page = buildSidePage({
      jerseys: [newest, other, older],
      sideKey: FCK.clubId,
      seasons: null,
    });

    expect(page?.name).toBe("F.C. København");
    expect(page?.tiles.map((tile) => tile.id)).toEqual([newest.id, older.id]);
    expect(page?.tiles[0]?.season).toBe("13/14");
  });

  it("is null when the side has no jerseys left, so the page goes back to Samling", () => {
    expect(
      buildSidePage({ jerseys: [jersey(AGF)], sideKey: FCK.clubId, seasons: null }),
    ).toBeNull();
    expect(buildSidePage({ jerseys: [], sideKey: FCK.clubId, seasons: null })).toBeNull();
  });

  it("finds a national team by its id", () => {
    const dk = jersey({ ...DENMARK, seasonId: "s-2010", seasonLabel: "2010" });
    const page = buildSidePage({ jerseys: [jersey(), dk], sideKey: "nt-dk", seasons: null });

    expect(page?.name).toBe("Danmark");
    expect(page?.tiles.map((tile) => tile.id)).toEqual([dk.id]);
  });

  it("has no seasons block without a season list (Track B)", () => {
    const page = buildSidePage({ jerseys: [jersey()], sideKey: FCK.clubId, seasons: null });

    expect(page?.seasons).toBeNull();
  });

  it("has no seasons block when the side's season list is empty", () => {
    const page = buildSidePage({ jerseys: [jersey()], sideKey: FCK.clubId, seasons: [] });

    expect(page?.seasons).toBeNull();
  });

  it("counts owned home seasons over the side's seasons, oldest first, with the span", () => {
    const home = jersey({ seasonId: "s-2011", seasonLabel: "2011/12" });
    const away = jersey({ seasonId: "s-2013", seasonLabel: "2013/14", type: "away" });

    const page = buildSidePage({
      jerseys: [away, home],
      sideKey: FCK.clubId,
      seasons: FCK_SEASONS,
    });

    expect(page?.seasons).toMatchObject({
      owned: 1,
      total: 4,
      span: "hjemmetrøjer fra 2010 til 2013",
      progressLabel: "1 af 4 hjemmetrøjer",
    });
    expect(page?.seasons?.cells.map((cell) => [cell.seasonId, cell.kind, cell.season])).toEqual([
      ["s-2010", "missing", "10/11"],
      ["s-2011", "owned", "11/12"],
      ["s-2012", "missing", "12/13"],
      ["s-2013", "missing", "13/14"],
    ]);
    // The away jersey is still among the side's own jerseys.
    expect(page?.tiles.map((tile) => tile.id)).toEqual([away.id, home.id]);
  });

  it("opens the newest home jersey of an owned season", () => {
    const newer = jersey();
    const older = jersey();

    const page = buildSidePage({
      jerseys: [newer, older],
      sideKey: FCK.clubId,
      seasons: FCK_SEASONS,
    });
    const owned = page?.seasons?.cells.find((cell) => cell.kind === "owned");

    expect(owned?.kind === "owned" && owned.jersey.id).toBe(newer.id);
  });

  it("marks a missing season that is already wished for", () => {
    const page = buildSidePage({
      jerseys: [jersey()],
      sideKey: FCK.clubId,
      seasons: FCK_SEASONS,
      wishedSeasonIds: new Set(["s-2012"]),
    });

    expect(
      page?.seasons?.cells.map((cell) => (cell.kind === "missing" ? cell.wished : "owned")),
    ).toEqual([false, "owned", true, false]);
  });

  it("writes the span once when the side has one season, and in English", () => {
    setLocale("en");
    const page = buildSidePage({
      jerseys: [jersey()],
      sideKey: FCK.clubId,
      seasons: [{ id: "s-2011", label: "2011/12" }],
    });

    expect(page?.seasons).toMatchObject({
      owned: 1,
      total: 1,
      span: "home jerseys from 2011",
      progressLabel: "1 of 1 home jerseys",
    });
  });

  it("leaves the span out when no season label has a year", () => {
    const page = buildSidePage({
      jerseys: [jersey({ seasonId: "s-x", seasonLabel: "Jubilæum" })],
      sideKey: FCK.clubId,
      seasons: [{ id: "s-x", label: "Jubilæum" }],
    });

    expect(page?.seasons?.span).toBeNull();
  });
});

describe("sideWish", () => {
  it("wishes the home jersey of a club season", () => {
    expect(sideWish({ kind: "club", id: FCK.clubId }, "s-2012")).toEqual({
      clubId: FCK.clubId,
      seasonId: "s-2012",
      type: "home",
    });
  });

  it("wishes the home jersey of a national team season", () => {
    expect(sideWish({ kind: "nationalTeam", id: "nt-dk" }, "s-2010")).toEqual({
      nationalTeamId: "nt-dk",
      seasonId: "s-2010",
      type: "home",
    });
  });
});

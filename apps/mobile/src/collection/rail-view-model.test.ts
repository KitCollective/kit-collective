import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { groupForRail, RAIL_GROUPINGS } from "@/collection/rail-view-model";
import { copy } from "@/locales";

let counter = 0;

function jersey(overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  counter += 1;
  const id = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
  return {
    id,
    clubId: "club-a",
    nationalTeamId: null,
    seasonId: "season-1",
    countryId: "country-1",
    leagueId: null,
    catalogKitId: null,
    type: "home",
    size: "m",
    condition: 7,
    countryLabel: "Danmark",
    leagueLabel: null,
    clubLabel: "Arsenal",
    nationalTeamLabel: null,
    seasonLabel: "2011/12",
    squadPlayers: [],
    photos: [],
    biddingEnabled: false,
    private: false,
    ...overrides,
  };
}

const premier = { leagueId: "league-pl", leagueLabel: "Premier League" };
const serieA = { leagueId: "league-sa", leagueLabel: "Serie A" };
const italy = {
  clubId: null,
  clubLabel: null,
  nationalTeamId: "nt-it",
  nationalTeamLabel: "Italien",
};
const juventus = { clubId: "club-j", clubLabel: "Juventus", ...serieA };

const arsenalLate = jersey({ ...premier, seasonLabel: "2011/12" });
const arsenalEarly = jersey({ ...premier, seasonLabel: "2003/04" });
const italia = jersey({ ...italy, seasonLabel: "2006" });
const juve = jersey({ ...juventus, seasonLabel: "2015/16" });
const retro = jersey({ ...juventus, seasonLabel: "Retro" });
const nineties = jersey({ ...juventus, seasonLabel: "1996/97" });
const all = [arsenalLate, juve, italia, retro, arsenalEarly, nineties];

const shape = (by: Parameters<typeof groupForRail>[1]) =>
  groupForRail(all, by).map((group) => [group.label, group.tiles.map((tile) => tile.id)]);

describe("rail groupings", () => {
  it("offers team, decade and league", () => {
    expect(RAIL_GROUPINGS.map((by) => copy.collection.railGroupings[by])).toEqual([
      "Hold",
      "Årti",
      "Liga",
    ]);
  });

  it("groups by club and national team A–Å, oldest season first", () => {
    expect(shape("team")).toEqual([
      ["Arsenal", [arsenalEarly.id, arsenalLate.id]],
      ["Italien", [italia.id]],
      ["Juventus", [nineties.id, juve.id, retro.id]],
    ]);
  });

  it("groups by the decade of the season, a season without a year last", () => {
    expect(shape("decade")).toEqual([
      ["90’erne", [nineties.id]],
      ["00’erne", [arsenalEarly.id, italia.id]],
      ["10’erne", [arsenalLate.id, juve.id]],
      ["Ukendt årti", [retro.id]],
    ]);
  });

  it("groups by league, with the jerseys without a league in their own group last", () => {
    expect(shape("league")).toEqual([
      ["Premier League", [arsenalEarly.id, arsenalLate.id]],
      ["Serie A", [nineties.id, juve.id, retro.id]],
      ["Uden liga", [italia.id]],
    ]);
  });

  it("gives every group its own key and nothing for an empty collection", () => {
    const keys = groupForRail(all, "league").map((group) => group.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(groupForRail([], "team")).toEqual([]);
  });
});

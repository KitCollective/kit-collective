import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { frontState, identityCity, profileFront } from "../src/profile/profile-front-model";

type Side = { club?: string; nationalTeam?: string; mark?: string };

function jersey(id: string, side: Side, overrides: Partial<CollectionJersey> = {}) {
  const fields: Partial<CollectionJersey> = {
    id,
    clubId: side.club,
    clubLabel: side.club,
    nationalTeamId: side.nationalTeam,
    nationalTeamLabel: side.nationalTeam,
    markUrl: side.mark,
    seasonLabel: "2011/12",
    private: false,
    photos: [],
    ...overrides,
  };
  // SAFETY: the view model reads only the fields set here.
  return fields as CollectionJersey;
}

const clubs = (...names: string[]) =>
  names.map((name, index) => jersey(`${name}-${index}`, { club: name }));

describe("the rail on Profil", () => {
  it("hangs the five newest jerseys, in the order the list gives them", () => {
    const front = profileFront(clubs("a", "b", "c", "d", "e", "f", "g"));
    expect(front.rail.map((tile) => tile.id)).toEqual(["a-0", "b-1", "c-2", "d-3", "e-4"]);
    expect(front.jerseyCount).toBe(7);
  });

  it("keeps a private jersey on the owner's own rail and in the count", () => {
    const front = profileFront([jersey("p", { club: "a" }, { private: true })]);
    expect(front.rail.map((tile) => tile.id)).toEqual(["p"]);
    expect(front.jerseyCount).toBe(1);
  });

  it("is empty without jerseys", () => {
    expect(profileFront([])).toEqual({
      rail: [],
      jerseyCount: 0,
      sideCount: 0,
      crests: [],
      moreSides: 0,
    });
  });
});

describe("the Sides collected", () => {
  it("counts clubs and national teams, a side with several jerseys once", () => {
    const front = profileFront([
      jersey("1", { club: "arsenal" }),
      jersey("2", { nationalTeam: "denmark" }),
      jersey("3", { club: "arsenal" }),
    ]);
    expect(front.sideCount).toBe(2);
    expect(front.crests.map((crest) => crest.key)).toEqual(["arsenal", "denmark"]);
    expect(front.moreSides).toBe(0);
  });

  it("puts the sides with the most jerseys first, and equal sides newest first", () => {
    const front = profileFront(clubs("a", "b", "c", "c", "b", "c"));
    expect(front.crests.map((crest) => [crest.key, crest.jerseyCount])).toEqual([
      ["c", 3],
      ["b", 2],
      ["a", 1],
    ]);
  });

  it("shows five crests and counts the rest", () => {
    const front = profileFront(clubs("a", "b", "c", "d", "e", "f", "g", "g"));
    expect(front.sideCount).toBe(7);
    expect(front.crests.map((crest) => crest.key)).toEqual(["g", "a", "b", "c", "d"]);
    expect(front.moreSides).toBe(2);
  });

  it("has no rest with exactly five sides", () => {
    const front = profileFront(clubs("a", "b", "c", "d", "e"));
    expect(front.crests).toHaveLength(5);
    expect(front.moreSides).toBe(0);
  });

  it("carries the name and the mark, and leaves a side without a mark unmarked", () => {
    const front = profileFront([
      jersey("1", { club: "arsenal", mark: "/marks/arsenal" }),
      jersey("2", { club: "lyngby" }),
    ]);
    expect(front.crests).toEqual([
      { key: "arsenal", name: "arsenal", markUrl: "/marks/arsenal", jerseyCount: 1 },
      { key: "lyngby", name: "lyngby", jerseyCount: 1 },
    ]);
  });

  it("does not count a jersey with neither club nor national team", () => {
    const front = profileFront([jersey("1", {}), jersey("2", { club: "a" })]);
    expect(front.sideCount).toBe(1);
    expect(front.jerseyCount).toBe(2);
  });
});

describe("the identity line", () => {
  it("is the city while Vis by is on", () => {
    expect(identityCity({ city: "Aarhus", showCity: true })).toBe("Aarhus");
  });

  it("is not there with the city hidden or unset", () => {
    expect(identityCity({ city: "Aarhus", showCity: false })).toBeNull();
    expect(identityCity({ city: null, showCity: true })).toBeNull();
  });
});

describe("what the front shows of the collection", () => {
  it("is loading until the list has come, and an error when the first load fails", () => {
    expect(frontState({ jerseys: null, loadFailed: false })).toBe("loading");
    expect(frontState({ jerseys: null, loadFailed: true })).toBe("error");
  });

  it("keeps what is shown when a later load fails, an empty collection too", () => {
    expect(frontState({ jerseys: [], loadFailed: true })).toBe("empty");
    expect(frontState({ jerseys: clubs("a"), loadFailed: true })).toBe("grid");
  });
});

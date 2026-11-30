import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { cityChoices } from "../src/profile/location-view-model";
import { ownProfileView } from "../src/profile/own-view-model";
import { editProfileRows, frontStrip } from "../src/profile/profile-view-model";

function jersey(id: string, overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  const fields: Partial<CollectionJersey> = {
    id,
    clubId: "c",
    nationalTeamId: null,
    clubLabel: "Arsenal",
    nationalTeamLabel: null,
    seasonLabel: "2011/12",
    biddingEnabled: false,
    private: false,
    photos: [
      {
        id: `photo-${id}`,
        role: "front",
        source: "camera",
        objectKey: id,
        photoUrl: `/photos/${id}`,
        ocrStatus: "none",
      },
    ],
    ...overrides,
  };
  // SAFETY: the view models under test read only the fields set here.
  return fields as CollectionJersey;
}

describe("ownProfileView (Se som andre)", () => {
  const jerseys = [
    jersey("a", { biddingEnabled: true }),
    jersey("b"),
    jersey("c", { private: true, biddingEnabled: true }),
  ];

  it("never shows a private jersey", () => {
    expect(ownProfileView(jerseys, "all").tiles.map((tile) => tile.id)).toEqual(["a", "b"]);
  });

  it("counts both tabs and narrows to the ones open for bids", () => {
    const view = ownProfileView(jerseys, "open");
    expect(view.tabs.map((tab) => tab.label)).toEqual(["Alle 2", "Åbne for bud 1"]);
    expect(view.tiles.map((tile) => tile.id)).toEqual(["a"]);
  });
});

describe("frontStrip", () => {
  it("takes the first photo of up to three jerseys", () => {
    const strip = frontStrip([jersey("a"), jersey("b"), jersey("c"), jersey("d")]);
    expect(strip).toEqual(["/photos/a", "/photos/b", "/photos/c"]);
  });
});

describe("editProfileRows", () => {
  it("shows the current value of each row", () => {
    expect(
      editProfileRows({
        handle: "nicklas_e",
        aboutMe: "Samler Serie A",
        city: "Aarhus",
        countryLabel: "Danmark",
      }),
    ).toEqual({ handle: "nicklas_e", about: "Samler Serie A", city: "Aarhus" });
  });

  it("falls back to the country, then to Tilføj", () => {
    expect(
      editProfileRows({ handle: "n", aboutMe: null, city: null, countryLabel: "Danmark" }),
    ).toMatchObject({ about: "Tilføj", city: "Danmark" });
    expect(editProfileRows({ handle: "n", aboutMe: "", city: null, countryLabel: null }).city).toBe(
      "Tilføj",
    );
  });
});

describe("cityChoices", () => {
  it("lists the popular cities of the country and no free tag without a search", () => {
    const choices = cityChoices({ countryLabel: "Danmark", query: "" });
    expect(choices.cities).toContain("Aarhus");
    expect(choices.freeTag).toBeNull();
  });

  it("filters and offers the typed name as a free tag", () => {
    expect(cityChoices({ countryLabel: "Danmark", query: " aar " })).toEqual({
      cities: ["Aarhus"],
      freeTag: "aar",
    });
  });

  it("offers no free tag for a city already in the list", () => {
    expect(cityChoices({ countryLabel: "Danmark", query: "aarhus" }).freeTag).toBeNull();
  });
});

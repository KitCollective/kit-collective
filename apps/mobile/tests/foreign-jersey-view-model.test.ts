import type { CollectionPeerJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { buildForeignJerseyView } from "../src/search/foreign-jersey-view-model";

function peerJersey(overrides: Partial<CollectionPeerJersey> = {}): CollectionPeerJersey {
  // SAFETY: the literal lists every field of the peer jersey the view model reads; the rest are fixture values.
  return {
    id: "00000000-0000-4000-8000-000000000105",
    clubId: "00000000-0000-4000-8000-0000000000c1",
    nationalTeamId: null,
    seasonId: "00000000-0000-4000-8000-0000000000a1",
    type: "home",
    clubLabel: "OB",
    seasonLabel: "2023/24",
    ownerHandle: "freja_e2e",
    ownerId: "00000000-0000-4000-8000-0000000000b1",
    ownerInitial: "F",
    biddingEnabled: true,
    size: "m",
    condition: 7,
    playerLabel: null,
    playerNumber: null,
    patches: [],
    ownerCity: "Odense",
    ownerJerseyCount: 3,
    myPendingBid: null,
    photos: [
      {
        id: "00000000-0000-4000-8000-0000000000f1",
        role: "front",
        photoUrl: "/photo/1",
      },
    ],
    ...overrides,
  } as CollectionPeerJersey;
}

describe("foreign jersey header", () => {
  it("names the type, then the player and number when there is one", () => {
    expect(buildForeignJerseyView(peerJersey()).caption).toBe("Hjemme");
    expect(
      buildForeignJerseyView(peerJersey({ playerLabel: "Haaland", playerNumber: "9" })).caption,
    ).toBe("Hjemme, Haaland 9");
    expect(buildForeignJerseyView(peerJersey({ playerLabel: "Haaland" })).caption).toBe(
      "Hjemme, Haaland",
    );
  });

  it("titles with the club and the season, with the side's mark", () => {
    const view = buildForeignJerseyView(peerJersey());

    expect(view.title).toBe("OB");
    expect(view.season).toBe("2023/24");
    expect(view.crestPath).toBe("/v1/collection/marks/club/00000000-0000-4000-8000-0000000000c1");
  });
});

describe("foreign jersey facts", () => {
  it("shows size and condition as print, and leaves Badge out without a badge", () => {
    expect(buildForeignJerseyView(peerJersey()).facts).toEqual([
      { key: "size", value: "M", caption: "Størrelse", print: true },
      {
        key: "condition",
        value: "7",
        caption: "Stand af 10",
        print: true,
        accessibilityLabel: "Stand, 7 af 10",
      },
    ]);
  });

  it("adds a Badge fact listing the badge labels", () => {
    const facts = buildForeignJerseyView(
      peerJersey({
        patches: [
          { id: "00000000-0000-4000-8000-0000000000e1", label: "Superliga" },
          { id: "00000000-0000-4000-8000-0000000000e2", label: "Fair play" },
        ],
      }),
    ).facts;

    expect(facts.map((fact) => fact.key)).toEqual(["size", "condition", "badge"]);
    expect(facts[2]).toMatchObject({ caption: "Badge", value: "Superliga, Fair play" });
  });
});

describe("foreign jersey owner row", () => {
  it("reads city and jersey count when the owner shows a city", () => {
    const owner = buildForeignJerseyView(peerJersey()).owner;

    expect(owner.handle).toBe("freja_e2e");
    expect(owner.caption).toBe("Odense, 3 trøjer");
    expect(owner.accessibilityLabel).toBe("Ejer, freja_e2e, Odense, 3 trøjer");
  });

  it("reads the count alone without a city, in the singular for one", () => {
    expect(buildForeignJerseyView(peerJersey({ ownerCity: null })).owner.caption).toBe("3 trøjer");
    expect(buildForeignJerseyView(peerJersey({ ownerJerseyCount: 1 })).owner.caption).toBe(
      "Odense, 1 trøje",
    );
  });

  it("opens the owner's Peer Profil", () => {
    expect(buildForeignJerseyView(peerJersey()).owner.href).toBe("/(tabs)/search/peer/freja_e2e");
  });
});

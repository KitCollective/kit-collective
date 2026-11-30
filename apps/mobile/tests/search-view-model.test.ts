import type {
  CollectionDiscoverHome,
  CollectionDiscoverJersey,
  CollectionDiscoverTypeahead,
  CollectionJersey,
} from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import {
  buildSearchHome,
  buildSearchTypeahead,
  kitDrillHref,
  playerDrillHref,
  type SearchShelf,
  searchBodyState,
  searchFailure,
} from "../src/search/search-view-model";

const CLUB_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_CLUB_ID = "22222222-2222-4222-8222-222222222222";
const TEAM_ID = "33333333-3333-4333-8333-333333333333";
const JERSEY_ID = "44444444-4444-4444-8444-444444444444";

function discoverJersey(overrides: Partial<CollectionDiscoverJersey> = {}) {
  // SAFETY: the fixture sets every required field of the discover jersey; photos are trimmed to what the view-model reads.
  return {
    id: JERSEY_ID,
    clubId: CLUB_ID,
    seasonId: "55555555-5555-4555-8555-555555555555",
    type: "home",
    clubLabel: "FC København",
    seasonLabel: "2023/24",
    ownerHandle: "mads",
    size: "m",
    photos: [{ id: "p1", photoUrl: "/photos/p1.jpg", role: "front" }],
    ...overrides,
  } as CollectionDiscoverJersey;
}

function fullHome(): CollectionDiscoverHome {
  return {
    clubs: [{ clubId: CLUB_ID, clubLabel: "FC København", jerseyCount: 2 }],
    nationalTeams: [{ nationalTeamId: TEAM_ID, nationalTeamLabel: "Danmark", jerseyCount: 5 }],
    openForBid: [discoverJersey()],
    collectors: [
      { handle: "mads", initial: "M", avatarUrl: null, jerseyCount: 3, openForBidCount: 1 },
    ],
    moreJerseys: [discoverJersey({ id: "66666666-6666-4666-8666-666666666666" })],
  };
}

function kinds(shelves: SearchShelf[]) {
  return shelves.map((shelf) => shelf.kind);
}

function shelfOf<K extends SearchShelf["kind"]>(shelves: SearchShelf[], kind: K) {
  const shelf = shelves.find((candidate) => candidate.kind === kind);
  expect(shelf, `expected a ${kind} shelf`).toBeTruthy();
  // SAFETY: `find` matched on `kind`, so the shelf is the member of the union with that kind.
  return shelf as Extract<SearchShelf, { kind: K }>;
}

function ownJersey(overrides: Partial<CollectionJersey> = {}) {
  // SAFETY: the view-model reads only the side of an own jersey and its mark.
  return {
    clubId: CLUB_ID,
    nationalTeamId: null,
    clubLabel: "FC København",
    nationalTeamLabel: null,
    ...overrides,
  } as CollectionJersey;
}

const ownDanmark = {
  clubId: null,
  nationalTeamId: TEAM_ID,
  clubLabel: null,
  nationalTeamLabel: "Danmark",
};

describe("buildSearchHome", () => {
  it("shows my teams, then Åbne for bud, then Samlere", () => {
    const { shelves } = buildSearchHome(fullHome(), [ownJersey()]);

    expect(kinds(shelves)).toEqual(["teams", "open-for-bid", "collectors"]);
    expect(shelfOf(shelves, "teams").title).toBe("Dine hold");
  });

  it("lists each of my sides once, the one I own most of first, ties in Danish order", () => {
    const { shelves } = buildSearchHome(fullHome(), [
      ownJersey({ clubId: OTHER_CLUB_ID, clubLabel: "Åbyhøj IF" }),
      ownJersey(),
      ownJersey(ownDanmark),
      ownJersey(ownDanmark),
    ]);

    expect(shelfOf(shelves, "teams").teams.map((team) => team.label)).toEqual([
      "Danmark",
      "FC København",
      "Åbyhøj IF",
    ]);
  });

  it("shows a team's mark when the API served one, and none otherwise", () => {
    const markUrl = `/v1/collection/marks/club/${CLUB_ID}`;
    const { shelves } = buildSearchHome(fullHome(), [
      ownJersey({ markUrl }),
      ownJersey(ownDanmark),
    ]);
    const teams = shelfOf(shelves, "teams").teams;

    expect(teams.find((team) => team.label === "FC København")?.crestPath).toBe(markUrl);
    expect(teams.find((team) => team.label === "Danmark")?.crestPath).toBeNull();
  });

  it("opens a club or a national team on the Søg catalog drill", () => {
    const { shelves } = buildSearchHome(fullHome(), [ownJersey(), ownJersey(ownDanmark)]);
    const teams = shelfOf(shelves, "teams").teams;

    expect(teams.find((team) => team.label === "FC København")?.href).toBe(
      `/(tabs)/search/club/${CLUB_ID}?label=${encodeURIComponent("FC København")}`,
    );
    expect(teams.find((team) => team.label === "Danmark")?.href).toBe(
      `/(tabs)/search/national-team/${TEAM_ID}?label=Danmark`,
    );
  });

  it("shows the most collected sides when I have no jersey of my own", () => {
    const { shelves } = buildSearchHome(fullHome(), []);
    const shelf = shelfOf(shelves, "teams");

    expect(shelf.title).toBe("Klubber og landshold");
    expect(shelf.teams.map((team) => team.label)).toEqual(["Danmark", "FC København"]);
    expect(shelf.teams[0]?.crestPath).toBe(`/v1/collection/marks/national_team/${TEAM_ID}`);
    expect(shelf.teams[1]?.crestPath).toBe(`/v1/collection/marks/club/${CLUB_ID}`);
  });

  it("gives a tile the club, crest, season and kit type, and neither size nor badge", () => {
    const { shelves } = buildSearchHome(fullHome(), []);
    const tile = shelfOf(shelves, "open-for-bid").tiles[0];

    expect(tile).toEqual({
      id: JERSEY_ID,
      href: `/(tabs)/search/${JERSEY_ID}`,
      club: "FC København",
      season: "2023/24",
      detail: "Hjemme",
      crestPath: `/v1/collection/marks/club/${CLUB_ID}`,
      photo: fullHome().openForBid?.[0]?.photos[0],
    });
  });

  it("previews four jerseys open for bid and points Se alle at the whole list", () => {
    const openForBid = ["1", "2", "3", "4", "5"].map((id) => discoverJersey({ id }));
    const { shelves } = buildSearchHome({ openForBid }, []);
    const shelf = shelfOf(shelves, "open-for-bid");

    expect(shelf.tiles.map((tile) => tile.id)).toEqual(["1", "2", "3", "4"]);
    expect(shelf.seeAllHref).toEqual({
      pathname: "/(tabs)/search",
      params: { shelf: "open-for-bid" },
    });
  });

  it("reads a collector row as handle, counts and Peer Profil", () => {
    const { shelves } = buildSearchHome(fullHome(), []);
    const row = shelfOf(shelves, "collectors").rows[0];

    expect(row).toEqual({
      handle: "mads",
      avatarUrl: null,
      caption: "3 trøjer · 1 åbne for bud",
      href: "/(tabs)/search/peer/mads",
    });
  });

  it("orders nothing by my own collection once suggestions are off", () => {
    const { shelves } = buildSearchHome({ ...fullHome(), personalised: false }, [ownJersey()]);
    const teams = shelfOf(shelves, "teams");

    expect(teams.title).toBe("Klubber og landshold");
    expect(teams.teams.map((team) => team.label)).toEqual(["Danmark", "FC København"]);
  });

  it("ends with the jerseys I have seen, when the server remembers any", () => {
    const home = { ...fullHome(), recentlySeen: [discoverJersey()] };
    const { shelves } = buildSearchHome(home, [ownJersey()]);

    expect(kinds(shelves).at(-1)).toBe("recently-seen");
    expect(shelfOf(shelves, "recently-seen").tiles.map((tile) => tile.id)).toEqual([JERSEY_ID]);
  });

  it("leaves out a shelf with nothing in it", () => {
    expect(kinds(buildSearchHome({ ...fullHome(), openForBid: [] }, []).shelves)).toEqual([
      "teams",
      "collectors",
    ]);
    expect(
      kinds(buildSearchHome({ ...fullHome(), clubs: [], nationalTeams: [] }, []).shelves),
    ).toEqual(["open-for-bid", "collectors"]);
    expect(kinds(buildSearchHome({ ...fullHome(), collectors: [] }, []).shelves)).toEqual([
      "teams",
      "open-for-bid",
    ]);
  });

  it("returns no shelves for an empty home, so the screen shows its Empty state", () => {
    expect(buildSearchHome({}, []).shelves).toEqual([]);
    expect(buildSearchHome({ moreJerseys: fullHome().moreJerseys }, []).shelves).toEqual([]);
  });
});

describe("searchFailure", () => {
  it("is offline when the request never reached the server", () => {
    expect(searchFailure(new TypeError("Network request failed"))).toBe("offline");
  });

  it("is an error when the server answered with one", () => {
    expect(searchFailure(new Error("Kunne ikke søge"))).toBe("error");
  });
});

describe("searchBodyState", () => {
  it("loads, then shows the content or that there is none", () => {
    expect(searchBodyState({ loading: true, failure: null, empty: true })).toBe("loading");
    expect(searchBodyState({ loading: false, failure: null, empty: false })).toBe("content");
    expect(searchBodyState({ loading: false, failure: null, empty: true })).toBe("empty");
  });

  it("says offline or error only when there is nothing to keep on screen", () => {
    expect(searchBodyState({ loading: false, failure: "offline", empty: true })).toBe("offline");
    expect(searchBodyState({ loading: false, failure: "error", empty: true })).toBe("error");
    expect(searchBodyState({ loading: false, failure: "offline", empty: false })).toBe("content");
  });
});

const PLAYER_ID = "77777777-7777-4777-8777-777777777777";
const OTHER_PLAYER_ID = "88888888-8888-4888-8888-888888888888";
const KIT_ID = "99999999-9999-4999-8999-999999999999";
const OTHER_KIT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const kitPhoto = {
  id: "kp1",
  source: "camera",
  role: "front",
  objectKey: "photos/kp1.jpg",
  photoUrl: "/photos/kp1.jpg",
  ocrStatus: "none",
} as const;

/** One hit of every kind, deliberately out of the order the screen shows them in. */
function scrambledTypeahead(): CollectionDiscoverTypeahead {
  return {
    collectors: [{ handle: "mads", initial: "M", avatarUrl: "/avatars/mads", jerseyCount: 4 }],
    kits: [
      { kitId: KIT_ID, label: "FC København 2023/24 Hjemme", jerseyCount: 1, photo: kitPhoto },
      { kitId: OTHER_KIT_ID, label: "Brøndby IF 2022/23 Ude", jerseyCount: 3, photo: null },
    ],
    players: [
      { playerId: PLAYER_ID, playerLabel: "Kasper Schmeichel", jerseyCount: 2, number: 1 },
      { playerId: OTHER_PLAYER_ID, playerLabel: "Pione Sisto", jerseyCount: 5, number: null },
    ],
    nationalTeams: [{ nationalTeamId: TEAM_ID, nationalTeamLabel: "Danmark", jerseyCount: 5 }],
    clubs: [
      { clubId: CLUB_ID, clubLabel: "FC København", jerseyCount: 2 },
      { clubId: OTHER_CLUB_ID, clubLabel: "Brøndby IF", jerseyCount: 7 },
    ],
    jerseys: [discoverJersey()],
  };
}

function hitOf(typeahead: CollectionDiscoverTypeahead, key: string) {
  const hit = buildSearchTypeahead(typeahead).hits.find((candidate) => candidate.key === key);
  expect(hit, `expected a hit ${key}`).toBeTruthy();
  // SAFETY: the expect above fails the test when no hit matched.
  return hit as ReturnType<typeof buildSearchTypeahead>["hits"][number];
}

describe("buildSearchTypeahead", () => {
  it("orders clubs and national teams together, then players, kits, collectors", () => {
    const { hits } = buildSearchTypeahead(scrambledTypeahead());

    expect(hits.map((hit) => hit.key)).toEqual([
      `club-${OTHER_CLUB_ID}`,
      `national-team-${TEAM_ID}`,
      `club-${CLUB_ID}`,
      `player-${OTHER_PLAYER_ID}`,
      `player-${PLAYER_ID}`,
      `kit-${OTHER_KIT_ID}`,
      `kit-${KIT_ID}`,
      "collector-mads",
    ]);
  });

  it("puts the most collected first inside a kind and breaks ties on label in Danish order", () => {
    const { hits } = buildSearchTypeahead({
      clubs: [
        { clubId: CLUB_ID, clubLabel: "Åbyhøj IF", jerseyCount: 2 },
        { clubId: OTHER_CLUB_ID, clubLabel: "Esbjerg fB", jerseyCount: 2 },
      ],
      nationalTeams: [{ nationalTeamId: TEAM_ID, nationalTeamLabel: "Brasilien", jerseyCount: 2 }],
    });

    // 'da' collation puts Å after Z.
    expect(hits.map((hit) => hit.name)).toEqual(["Brasilien", "Esbjerg fB", "Åbyhøj IF"]);
  });

  it("captions every hit with its kind and the jersey count", () => {
    const typeahead = scrambledTypeahead();

    expect(hitOf(typeahead, `club-${CLUB_ID}`).caption).toBe("Klub · 2 trøjer");
    expect(hitOf(typeahead, `national-team-${TEAM_ID}`).caption).toBe("Landshold · 5 trøjer");
    expect(hitOf(typeahead, `player-${PLAYER_ID}`).caption).toBe("Spiller · 2 trøjer");
    expect(hitOf(typeahead, `kit-${OTHER_KIT_ID}`).caption).toBe("Kit · 3 trøjer");
    expect(hitOf(typeahead, "collector-mads").caption).toBe("Samler · 4 trøjer");
  });

  it("reads one copy as 1 trøje", () => {
    expect(hitOf(scrambledTypeahead(), `kit-${KIT_ID}`).caption).toBe("Kit · 1 trøje");
  });

  it("names a hit for the screen reader as name, then kind", () => {
    const typeahead = scrambledTypeahead();

    expect(hitOf(typeahead, `club-${CLUB_ID}`).accessibilityLabel).toBe("FC København, Klub");
    expect(hitOf(typeahead, `national-team-${TEAM_ID}`).accessibilityLabel).toBe(
      "Danmark, Landshold",
    );
    expect(hitOf(typeahead, `player-${PLAYER_ID}`).accessibilityLabel).toBe(
      "Kasper Schmeichel, Spiller",
    );
    expect(hitOf(typeahead, `kit-${KIT_ID}`).accessibilityLabel).toBe(
      "FC København 2023/24 Hjemme, Kit",
    );
    expect(hitOf(typeahead, "collector-mads").accessibilityLabel).toBe("mads, Samler");
  });

  it("leads a club or a national team with initials, a player with a number, a kit with a thumb, a collector with an avatar", () => {
    const typeahead = scrambledTypeahead();

    expect(hitOf(typeahead, `club-${CLUB_ID}`).leading).toEqual({
      kind: "initials",
      label: "FK",
    });
    expect(hitOf(typeahead, `national-team-${TEAM_ID}`).leading).toEqual({
      kind: "initials",
      label: "DA",
    });
    expect(hitOf(typeahead, `player-${PLAYER_ID}`).leading).toEqual({ kind: "number", number: 1 });
    expect(hitOf(typeahead, `kit-${KIT_ID}`).leading).toEqual({ kind: "thumb", photo: kitPhoto });
    expect(hitOf(typeahead, "collector-mads").leading).toEqual({
      kind: "avatar",
      handle: "mads",
      avatarUrl: "/avatars/mads",
    });
  });

  it("falls back to initials for a player without a number and a kit without a photo", () => {
    const typeahead = scrambledTypeahead();

    expect(hitOf(typeahead, `player-${OTHER_PLAYER_ID}`).leading).toEqual({
      kind: "initials",
      label: "PS",
    });
    expect(hitOf(typeahead, `kit-${OTHER_KIT_ID}`).leading).toEqual({
      kind: "initials",
      label: "BI",
    });
  });

  it("opens each hit on its drill: club, national team, player, kit, Peer Profil", () => {
    const typeahead = scrambledTypeahead();
    const label = (value: string) => encodeURIComponent(value);

    expect(hitOf(typeahead, `club-${CLUB_ID}`).href).toBe(
      `/(tabs)/search/club/${CLUB_ID}?label=${label("FC København")}`,
    );
    expect(hitOf(typeahead, `national-team-${TEAM_ID}`).href).toBe(
      `/(tabs)/search/national-team/${TEAM_ID}?label=${label("Danmark")}`,
    );
    expect(hitOf(typeahead, `player-${PLAYER_ID}`).href).toBe(
      `/(tabs)/search/player/${PLAYER_ID}?label=${label("Kasper Schmeichel")}`,
    );
    expect(hitOf(typeahead, `kit-${KIT_ID}`).href).toBe(
      `/(tabs)/search/kit/${KIT_ID}?label=${label("FC København 2023/24 Hjemme")}`,
    );
    expect(hitOf(typeahead, "collector-mads").href).toBe("/(tabs)/search/peer/mads");
  });

  it("exposes the player and kit drill hrefs next to the club and national team ones", () => {
    expect(playerDrillHref(PLAYER_ID, "Pione Sisto")).toBe(
      `/(tabs)/search/player/${PLAYER_ID}?label=Pione%20Sisto`,
    );
    expect(kitDrillHref(KIT_ID, "OB 2023/24 Ude")).toBe(
      `/(tabs)/search/kit/${KIT_ID}?label=OB%202023%2F24%20Ude`,
    );
  });

  it("builds the Trøjer grid from the jerseys as tiles, and counts them", () => {
    const { tiles, jerseyCount } = buildSearchTypeahead(scrambledTypeahead());

    expect(jerseyCount).toBe(1);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({ club: "FC København", season: "2023/24" });
    expect(tiles[0]?.href).toBe(`/(tabs)/search/${JERSEY_ID}`);
  });

  it("returns nothing for an empty typeahead, so the screen shows Ingen resultater", () => {
    expect(buildSearchTypeahead({})).toEqual({ hits: [], tiles: [], jerseyCount: 0 });
  });

  it("keeps the Trøjer grid when there are jerseys but no hit", () => {
    const result = buildSearchTypeahead({ jerseys: [discoverJersey()] });

    expect(result.hits).toEqual([]);
    expect(result.tiles).toHaveLength(1);
  });
});

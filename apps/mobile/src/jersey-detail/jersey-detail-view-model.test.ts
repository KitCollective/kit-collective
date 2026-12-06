import type { CollectionJersey } from "@kit/api-contract";
import { MAX_USER_JERSEY_PHOTOS } from "@kit/domain";
import { describe, expect, it } from "vitest";
import {
  buildJerseyDetailView,
  canAddJerseyPhoto,
  isNewStory,
  jerseyDeleteConfirmCopy,
  jerseyPhotoChoices,
  jerseyVisibilityOf,
  jerseyVisibilityView,
  replaceJerseyInList,
} from "@/jersey-detail/jersey-detail-view-model";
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
    clubLabel: "Brøndby IF",
    nationalTeamLabel: null,
    seasonLabel: "2023/24",
    squadPlayers: [],
    photos: [],
    biddingEnabled: false,
    private: false,
    ...overrides,
  };
}

const formatTime = (iso: string) => `t(${iso})`;

function view(own: CollectionJersey) {
  return buildJerseyDetailView({ jersey: own, formatTime });
}

describe("hidden by Staff", () => {
  it("tells the owner others cannot see it and where to ask", () => {
    const notice = view(jersey({ hiddenByStaff: true })).hiddenNotice;

    expect(notice).toEqual({
      title: copy.jerseyDetail.hiddenByStaff.title,
      message: copy.jerseyDetail.hiddenByStaff.message,
    });
    expect(notice?.message).toContain("Hjælp og kontakt");
  });

  it("says nothing on a jersey Staff did not hide", () => {
    expect(view(jersey({})).hiddenNotice).toBeNull();
    expect(view(jersey({ hiddenByStaff: false })).hiddenNotice).toBeNull();
  });
});

describe("header", () => {
  it("shows the club, the season, the type and the player with the number", () => {
    const header = view(jersey({ playerLabel: "Henry", playerNumber: "12" })).header;

    expect(header.title).toBe("Brøndby IF");
    expect(header.season).toBe("2023/24");
    expect(header.details.map((detail) => detail.text)).toEqual(["Hjemme", "Henry 12"]);
  });

  it("leaves the player out of the line when there is none", () => {
    expect(view(jersey()).header.details.map((detail) => detail.key)).toEqual(["type"]);
  });

  it("names a player without a shirt number alone", () => {
    const header = view(jersey({ playerLabel: "Ny Spiller", playerNumber: null })).header;
    expect(header.details[1]?.text).toBe("Ny Spiller");
  });

  it("falls back to the national team, which stays a target", () => {
    const { header } = view(
      jersey({
        clubId: null,
        clubLabel: null,
        nationalTeamId: "nt",
        nationalTeamLabel: "Danmark",
      }),
    );
    expect(header.title).toBe("Danmark");
    expect(header.club.accessibilityLabel).toBe("Klub, Danmark");
  });

  it("carries the mark of the side, or none", () => {
    expect(view(jersey({ markUrl: "/v1/marks/a" })).header.markUrl).toBe("/v1/marks/a");
    expect(view(jersey()).header.markUrl).toBeNull();
  });

  it("makes each fact a target that says its value and what it does", () => {
    const header = view(jersey({ playerLabel: "Henry", playerNumber: "12" })).header;

    expect(header.club).toEqual({
      accessibilityLabel: "Klub, Brøndby IF",
      accessibilityHint: "Ændrer klub",
    });
    expect(header.seasonTarget).toEqual({
      accessibilityLabel: "Sæson, 2023/24",
      accessibilityHint: "Ændrer sæson",
    });
    expect(
      header.details.map((detail) => [detail.accessibilityLabel, detail.accessibilityHint]),
    ).toEqual([
      ["Type, Hjemme", "Ændrer type"],
      ["Spiller på ryggen, Henry, nummer 12", "Ændrer spiller"],
    ]);
  });

  it("names the page by club and season", () => {
    expect(view(jersey()).pageTitle).toBe("Brøndby IF 2023/24");
  });
});

describe("a missing player", () => {
  it("is offered as a row", () => {
    expect(view(jersey()).addPlayer).toEqual({ title: "Spiller på ryggen", value: "Tilføj" });
  });

  it("is not offered when the jersey has one", () => {
    expect(view(jersey({ playerLabel: "Henry" })).addPlayer).toBeNull();
  });
});

describe("facts", () => {
  it("shows size, condition, league and badge as value and caption", () => {
    const { facts } = view(
      jersey({
        size: "xl",
        condition: 10,
        leagueLabel: "Superligaen",
        patches: [
          { id: "00000000-0000-4000-8000-0000000000a1", label: "Champions League" },
          { id: "00000000-0000-4000-8000-0000000000a2", label: "Fair Play" },
        ],
      }),
    );

    expect(facts.map((fact) => [fact.key, fact.kind, fact.value, fact.caption])).toEqual([
      ["size", "print", "XL", "Størrelse"],
      ["condition", "print", "10", "Stand af 10"],
      ["league", "mark", "Superligaen", "Superligaen"],
      ["badge", "text", "Champions League, Fair Play", "Badge"],
    ]);
    expect(facts.map((fact) => fact.accessibilityLabel)).toEqual([
      "Størrelse, XL",
      "Stand, 10 af 10",
      "Liga, Superligaen",
      "Badge, Champions League, Fair Play",
    ]);
    expect(facts.map((fact) => fact.accessibilityHint)).toEqual([
      "Ændrer størrelse",
      "Ændrer stand",
      undefined,
      "Ændrer badge",
    ]);
  });

  it("offers a missing badge as an action", () => {
    const badge = view(jersey()).facts.find((fact) => fact.key === "badge");
    expect(badge).toMatchObject({
      kind: "add",
      value: "Tilføj",
      accessibilityLabel: "Badge, Tilføj",
    });
  });

  it("gives the league column the league's own mark", () => {
    const { facts } = view(
      jersey({ leagueId: "00000000-0000-4000-8000-0000000000b1", leagueLabel: "Superligaen" }),
    );

    expect(facts.find((fact) => fact.key === "league")?.markPath).toBe(
      "/v1/collection/marks/league/00000000-0000-4000-8000-0000000000b1",
    );
  });

  it("has no league column without a league", () => {
    expect(view(jersey()).facts.map((fact) => fact.key)).toEqual(["size", "condition", "badge"]);
  });
});

describe("bid row", () => {
  it("is absent without unanswered bids", () => {
    expect(view(jersey()).bidRow).toBeNull();
    expect(view(jersey({ unansweredBidCount: 0 })).bidRow).toBeNull();
  });

  it("opens the thread when one collector has bid", () => {
    const row = view(
      jersey({
        unansweredBidCount: 2,
        unansweredBidLatestAt: "2026-10-15T10:00:00.000Z",
        unansweredBidConversationId: "11111111-1111-4111-8111-111111111111",
      }),
    ).bidRow;

    expect(row).toEqual({
      text: "2 bud venter på svar",
      actionLabel: "Se bud",
      target: { kind: "thread", conversationId: "11111111-1111-4111-8111-111111111111" },
      accessibilityLabel: "2 bud venter på svar, seneste t(2026-10-15T10:00:00.000Z)",
      accessibilityHint: "Åbner samtalen",
    });
  });

  it("opens Indbakke filtered to the jersey when several have bid", () => {
    const own = jersey({ unansweredBidCount: 3, unansweredBidConversationId: null });
    const row = view(own).bidRow;

    expect(row?.target).toEqual({ kind: "inbox", jerseyId: own.id });
    expect(row?.accessibilityHint).toBe("Åbner Indbakke for denne trøje");
    expect(row?.accessibilityLabel).toBe("3 bud venter på svar");
  });

  it("shows no amount", () => {
    const row = view(jersey({ unansweredBidCount: 1 })).bidRow;
    expect(row?.text).toBe("1 bud venter på svar");
    expect(JSON.stringify(row)).not.toMatch(/kr\b/);
  });
});

describe("photo strip", () => {
  const photo = (id: string) => ({
    id,
    role: "other" as const,
    source: "gallery" as const,
    objectKey: id,
    photoUrl: `/v1/photos/${id}`,
    ocrStatus: "none" as const,
  });

  it("holds every photo after the first, with its place among all of them", () => {
    const { stripPhotos } = view(jersey({ photos: [photo("a"), photo("b"), photo("c")] }));

    expect(stripPhotos).toEqual([
      { id: "b", photoUrl: "/v1/photos/b", accessibilityLabel: "Brøndby IF, foto 2 af 3" },
      { id: "c", photoUrl: "/v1/photos/c", accessibilityLabel: "Brøndby IF, foto 3 af 3" },
    ]);
  });

  it("is empty with one photo", () => {
    expect(view(jersey({ photos: [photo("a")] })).stripPhotos).toEqual([]);
  });
});

describe("a signed jersey and its story", () => {
  const photo = (id: string, role: CollectionJersey["photos"][number]["role"] = "other") => ({
    id,
    role,
    source: "gallery" as const,
    objectKey: id,
    photoUrl: `/v1/photos/${id}`,
    ocrStatus: "none" as const,
  });

  it("quotes the story, and tapping it changes it", () => {
    const own = view(jersey({ notes: "Fra tribunen." }));

    expect(own.story).toMatchObject({
      text: "”Fra tribunen.”",
      accessibilityLabel: "Historie, Fra tribunen.",
      accessibilityHint: "Ændrer historien",
    });
    expect(own.addStory).toBeNull();
  });

  it("offers to write a story while there is none", () => {
    const own = view(jersey({ notes: null }));

    expect(own.story).toBeNull();
    expect(own.addStory).toEqual({ title: "Historie", value: "Tilføj" });
  });

  it("shows the signature close-up large, and not again in the strip", () => {
    const own = view(
      jersey({
        signed: true,
        photos: [photo("a", "front"), photo("b", "signature"), photo("c", "back")],
      }),
    );

    expect(own.signature).toEqual({
      id: "b",
      photoUrl: "/v1/photos/b",
      caption: "Signeret",
      accessibilityLabel: "Brøndby IF, nærbillede af signaturen",
    });
    expect(own.stripPhotos.map((item) => item.id)).toEqual(["c"]);
    expect(own.addSignature).toBeNull();
  });

  it("asks for the signature close-up on a signed jersey that has none", () => {
    const own = view(jersey({ signed: true, photos: [photo("a", "front")] }));

    expect(own.signature).toBeNull();
    expect(own.addSignature).toEqual({ title: "Nærbillede af signaturen", value: "Tilføj" });
  });

  it("does not ask for the signature close-up at the photo cap", () => {
    const photos = Array.from({ length: MAX_USER_JERSEY_PHOTOS }, (_, index) => photo(`p${index}`));

    expect(view(jersey({ signed: true, photos })).addSignature).toBeNull();
  });

  it("keeps a signature close-up in the strip once the jersey is unmarked", () => {
    const own = view(
      jersey({ signed: false, photos: [photo("a", "front"), photo("b", "signature")] }),
    );

    expect(own.signature).toBeNull();
    expect(own.addSignature).toBeNull();
    expect(own.stripPhotos.map((item) => item.id)).toEqual(["b"]);
  });

  it("names what a close-up in the strip shows", () => {
    const own = view(
      jersey({ photos: [photo("a", "front"), photo("b", "neck_label"), photo("c", "badge")] }),
    );

    expect(own.stripPhotos.map((item) => item.accessibilityLabel)).toEqual([
      "Brøndby IF, nærbillede af nakkemærket, foto 2 af 3",
      "Brøndby IF, nærbillede af badget, foto 3 af 3",
    ]);
  });

  it("offers each close-up when adding a photo, the signature only on a signed jersey", () => {
    expect(jerseyPhotoChoices(false).map((choice) => choice.role)).toEqual([
      "other",
      "neck_label",
      "badge",
    ]);
    expect(jerseyPhotoChoices(true)).toEqual([
      { role: "other", title: "Tilføj foto" },
      { role: "signature", title: "Nærbillede af signaturen" },
      { role: "neck_label", title: "Nærbillede af nakkemærket" },
      { role: "badge", title: "Nærbillede af badget" },
    ]);
  });

  it("saves a story only when it says something new", () => {
    expect(isNewStory("Før", " Før ")).toBe(false);
    expect(isNewStory(null, "   ")).toBe(false);
    expect(isNewStory(null, "Ny")).toBe(true);
    expect(isNewStory("Før", "")).toBe(true);
  });
});

describe("Jersey visibility", () => {
  it("reads each stored pair as its step", () => {
    expect(jerseyVisibilityOf({ private: true, biddingEnabled: false })).toBe("private");
    expect(jerseyVisibilityOf({ private: false, biddingEnabled: false })).toBe("visible");
    expect(jerseyVisibilityOf({ private: false, biddingEnabled: true })).toBe("open_for_bids");
  });

  it("takes the step the API names", () => {
    expect(
      jerseyVisibilityOf({ private: false, biddingEnabled: true, visibility: "open_for_bids" }),
    ).toBe("open_for_bids");
  });

  it("offers Privat, Synlig and Åben for bud, in that order, with exactly one chosen", () => {
    const view = jerseyVisibilityView("visible");

    expect(view.options.map((option) => option.label)).toEqual([
      "Privat",
      "Synlig",
      "Åben for bud",
    ]);
    expect(view.options.map((option) => option.value)).toEqual([
      "private",
      "visible",
      "open_for_bids",
    ]);
    expect(view.value).toBe("visible");
  });

  it("changes the line under the control with the step", () => {
    expect(jerseyVisibilityView("private").line).toBe("Kun du kan se trøjen.");
    expect(jerseyVisibilityView("visible").line).toBe("Andre kan se trøjen, men ikke byde på den.");
    expect(jerseyVisibilityView("open_for_bids").line).toBe(
      "Andre kan finde trøjen under Søg og sende dig et bud.",
    );
  });

  it("is read as Synlighed and the step", () => {
    const view = jerseyVisibilityView("private");

    expect(view.label).toBe("Synlighed");
    expect(view.options.map((option) => option.accessibilityLabel)).toEqual([
      "Synlighed, Privat",
      "Synlighed, Synlig",
      "Synlighed, Åben for bud",
    ]);
  });
});

describe("delete confirmation", () => {
  it("shows the jersey and says what is removed, declined and kept", () => {
    const copy = jerseyDeleteConfirmCopy(jersey({ type: "away" }));

    expect(copy.title).toBe("Slet trøjen?");
    expect(copy.jerseyTitle).toBe("Brøndby IF");
    expect(copy.jerseyMeta).toBe("2023/24, ude");
    expect(copy.consequence).toContain("Trøjen og dens fotos fjernes");
    expect(copy.consequence).toContain("Åbne bud på den afvises");
    expect(copy.consequence).toContain("samtalerne bliver liggende");
    expect(copy.confirmLabel).toBe("Slet trøjen");
    expect(copy.keepLabel).toBe("Behold");
  });

  it("never says that conversations or bids are deleted (CONTEXT.md: Conversation)", () => {
    const copy = jerseyDeleteConfirmCopy(jersey());
    const text = `${copy.title} ${copy.consequence}`.toLowerCase();

    expect(text).not.toMatch(/samtal\w* (slettes|fjernes)/);
    expect(text).not.toMatch(/bud (slettes|fjernes)/);
    expect(text).not.toContain("slettet");
  });
});

describe("adding a photo", () => {
  it("is offered below the photo cap", () => {
    expect(canAddJerseyPhoto(0)).toBe(true);
    expect(canAddJerseyPhoto(MAX_USER_JERSEY_PHOTOS - 1)).toBe(true);
  });

  it("is not offered at or above the photo cap", () => {
    expect(canAddJerseyPhoto(MAX_USER_JERSEY_PHOTOS)).toBe(false);
    expect(canAddJerseyPhoto(MAX_USER_JERSEY_PHOTOS + 1)).toBe(false);
  });

  it("has a short Danish failure message", () => {
    expect(copy.jerseyDetail.photoAddError).toBe("Fotoet kunne ikke tilføjes. Prøv igen.");
  });
});

describe("replaceJerseyInList", () => {
  it("swaps the matching jersey and keeps order and the others", () => {
    const first = jersey();
    const second = jersey();
    const updated = { ...second, seasonLabel: "2024/25" };

    const next = replaceJerseyInList([first, second], updated);

    expect(next).toEqual([first, updated]);
    expect(next[0]).toBe(first);
  });

  it("leaves the list alone when the jersey is not in it", () => {
    const list = [jersey()];
    expect(replaceJerseyInList(list, jersey())).toEqual(list);
  });
});

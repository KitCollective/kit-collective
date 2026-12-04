import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { WishlistEntry } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { bulkOverviewView } from "../src/capture/bulkOverview";
import {
  applyGroupingSuggestion,
  createCaptureSession,
  getActiveDraft,
  setDraftClub,
  setDraftNationalTeam,
} from "../src/capture/captureSession";
import type { CaptureSessionState } from "../src/capture/captureSessionTypes";
import { resolveIdentityBlock } from "../src/capture/confirmIdentityBlock";
import { pilesView } from "../src/capture/pileMoves";
import { sortingView } from "../src/capture/sortingPiles";
import { markPath, pickerRowSide } from "../src/catalog/side-mark";
import { buildWishlistViewModel } from "../src/wishlist/wishlist-view-model";

// docs/design-system.md → Trøjerummet 5, Revision 2026-12-03, 4 · Even crests: every `Crest`
// that has a side passes its mark; without a side it keeps the first letter.

const CLUB_ID = "550e8400-e29b-41d4-a716-446655440000";
const TEAM_ID = "550e8400-e29b-41d4-a716-446655440001";
const CLUB_MARK = `/v1/collection/marks/club/${CLUB_ID}`;
const TEAM_MARK = `/v1/collection/marks/national_team/${TEAM_ID}`;
const URIS = Array.from({ length: 6 }, (_, index) => `file:///photos/p-${index}.jpg`);

describe("markPath", () => {
  it("points at the club's or the national team's mark", () => {
    expect(markPath({ clubId: CLUB_ID, nationalTeamId: null })).toBe(CLUB_MARK);
    expect(markPath({ clubId: null, nationalTeamId: TEAM_ID })).toBe(TEAM_MARK);
  });

  it("is null without a side, so the crest keeps its letter", () => {
    expect(markPath({ clubId: null, nationalTeamId: null })).toBeNull();
    expect(markPath(null)).toBeNull();
  });

  it("reads a catalog picker row by its kind", () => {
    expect(markPath(pickerRowSide({ id: CLUB_ID, kind: "club" }))).toBe(CLUB_MARK);
    expect(markPath(pickerRowSide({ id: TEAM_ID, kind: "national_team" }))).toBe(TEAM_MARK);
    expect(markPath(pickerRowSide({ id: CLUB_ID }))).toBeNull();
  });
});

/** Three jerseys of two photos each: a club, a national team, and one without a side. */
function sides(): CaptureSessionState {
  let state = createCaptureSession(URIS);
  const groups = [0, 2, 4].map((from) => ({
    photoIds: URIS.slice(from, from + 2).map((uri) => state.photoIdByUri![uri]!),
    confidence: 90,
  }));
  state = applyGroupingSuggestion(state, { groups });
  const [club, team] = state.drafts;
  state = setDraftClub(state, club!.id, CLUB_ID, "Arsenal");
  return setDraftNationalTeam(state, team!.id, TEAM_ID, "Danmark");
}

describe("capture piles carry the side's mark", () => {
  it("on the sorting piles", () => {
    // Newest first.
    const piles = sortingView(sides(), { analyzing: false }).piles;
    expect(piles.map((pile) => pile.crestPath)).toEqual([null, TEAM_MARK, CLUB_MARK]);
  });

  it("on the overview tiles", () => {
    const tiles = bulkOverviewView(sides(), { readingIds: new Set() }).tiles;
    expect(tiles.map((tile) => tile.crestPath)).toEqual([CLUB_MARK, TEAM_MARK, null]);
  });

  it("on the piles a photo is moved between", () => {
    const piles = pilesView(sides(), { selectedUri: null });
    expect(piles.map((pile) => pile.crestPath)).toEqual([CLUB_MARK, TEAM_MARK, null]);
  });
});

describe("the confirm identity block carries the mark of the side it names", () => {
  const input = { visionOn: true, inFlight: false, filledByVision: false, suggestion: null };

  it("the chosen club", () => {
    const session = createCaptureSession([URIS[0]!]);
    const id = getActiveDraft(session).id;
    const draft = getActiveDraft(setDraftClub(session, id, CLUB_ID, "Arsenal"));
    expect(resolveIdentityBlock({ ...input, draft }).crestPath).toBe(CLUB_MARK);
  });

  it("Vision's guess, while it is a question", () => {
    const draft = getActiveDraft(createCaptureSession([URIS[0]!]));
    const suggestion = { nationalTeamId: TEAM_ID, nationalTeamLabel: "Danmark", confidence: 40 };
    const block = resolveIdentityBlock({ ...input, draft, suggestion });
    expect(block.headline).toBe("Danmark?");
    expect(block.crestPath).toBe(TEAM_MARK);
  });

  it("nothing without a side", () => {
    const draft = getActiveDraft(createCaptureSession([URIS[0]!]));
    expect(resolveIdentityBlock({ ...input, draft }).crestPath).toBeNull();
  });
});

describe("wishlist rows carry the side's mark", () => {
  const wish = (overrides: Partial<WishlistEntry>): WishlistEntry => ({
    id: CLUB_ID,
    name: "Arsenal",
    meta: "Arsenal",
    clubId: null,
    clubLabel: null,
    nationalTeamId: null,
    nationalTeamLabel: null,
    seasonId: null,
    seasonLabel: null,
    type: "home",
    typeLabel: "Hjemme",
    size: null,
    sizeLabel: null,
    matches: [],
    matchCount: 0,
    unseenCount: 0,
    ...overrides,
  });
  const entries = [
    wish({ clubId: CLUB_ID, clubLabel: "Arsenal" }),
    wish({ id: TEAM_ID, nationalTeamId: TEAM_ID, nationalTeamLabel: "Danmark" }),
    wish({ id: "550e8400-e29b-41d4-a716-446655440002" }),
  ];

  it("on a searching wish, a lapsed one and a found one", () => {
    for (const access of ["list", "lapsed"] as const) {
      const rows = buildWishlistViewModel(entries, access).searching;
      expect(rows.map((row) => row.crestPath)).toEqual([CLUB_MARK, TEAM_MARK, null]);
    }
    const found = wish({
      clubId: CLUB_ID,
      clubLabel: "Arsenal",
      matches: [
        {
          jerseyId: TEAM_ID,
          thumbUrl: `/v1/collection/showcase/photos/${TEAM_ID}`,
          ownerHandle: "anna",
          foundAt: new Date().toISOString(),
          seen: false,
        },
      ],
      matchCount: 1,
      unseenCount: 1,
    });
    expect(buildWishlistViewModel([found]).found[0]!.crestPath).toBe(CLUB_MARK);
  });
});

// Vitest has no React Native renderer, so each spot is pinned from its source: the crest is
// handed the side's mark, and `Crest` itself falls back to the letter when there is none.
describe("every crest with a side is handed its mark", () => {
  const SPOTS = [
    "src/ui/pile-row.tsx",
    "src/ui/move-target.tsx",
    "src/ui/landing-jersey.tsx",
    "src/ui/bulk-tile.tsx",
    "src/components/season-picker-overlay.tsx",
    "src/components/catalog-picker-modal.tsx",
    "src/components/confirm-data-screen.tsx",
    "src/components/confirm-identity-block.tsx",
    "app/(capture)/check.tsx",
    "src/wishlist/wish-row.tsx",
    "src/wishlist/wish-match.tsx",
  ];

  it.each(SPOTS)("%s", (file) => {
    const source = readFileSync(join(__dirname, "..", file), "utf8");
    const crests = source.match(/<Crest\b[^>]*>/g) ?? [];
    expect(crests.length).toBeGreaterThan(0);
    for (const crest of crests) {
      expect(crest).toMatch(/\buri=\{/);
      expect(crest).toMatch(/\bheaders=\{/);
    }
  });

  // The season picker's title crest is the side the seasons belong to: both capture callers
  // hand it that side's mark path.
  it.each(["src/components/confirm-data-screen.tsx", "src/components/confirm-season-picker.tsx"])(
    "%s hands the season picker its side's mark",
    (file) => {
      const source = readFileSync(join(__dirname, "..", file), "utf8");
      const picker = source.match(/<SeasonPickerOverlay\b[\s\S]*?\/>/)?.[0] ?? "";
      expect(picker).toMatch(/\bmarkPath=\{/);
    },
  );

  it("Confirm hands its season picker the draft's mark", () => {
    const source = readFileSync(join(__dirname, "../app/(capture)/confirm.tsx"), "utf8");
    const picker = source.match(/<ConfirmSeasonPicker\b[\s\S]*?\/>/)?.[0] ?? "";
    expect(picker).toMatch(/\bmarkPath=\{markPath\(draft\)\}/);
  });

  it("Crest shows the first letter without a mark", () => {
    const source = readFileSync(join(__dirname, "../src/ui/crest.tsx"), "utf8");
    expect(source).toMatch(/hasMark && uri \?/);
    expect(source).toContain("crestInitial(name)");
  });
});

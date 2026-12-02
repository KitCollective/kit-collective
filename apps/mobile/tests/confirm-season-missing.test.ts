import type { VisionJobResponse } from "@kit/api-contract";
import { describe, expect, it, vi } from "vitest";
import {
  answerMissingSeason,
  type CaptureSessionState,
  createCaptureSession,
  getActiveDraft,
  selectDraftCondition,
  selectDraftSize,
  setDraftClub,
  setDraftNationalTeam,
} from "../src/capture/captureSession";
import {
  confirmDockButton,
  confirmSaveEnabled,
  type IdentityBlockInput,
  resolveIdentityBlock,
} from "../src/capture/confirmIdentityBlock";
import {
  EMPTY_IDENTITY_DRAFT_STATE,
  type IdentityDraftState,
  landIdentityResult,
  seasonOfferFromAccepted,
} from "../src/capture/identityDraftState";
import { copy } from "../src/locales";

const TEAM = "550e8400-e29b-41d4-a716-446655440000";
const OTHER_TEAM = "550e8400-e29b-41d4-a716-446655440009";
const SEASON_2014 = "550e8400-e29b-41d4-a716-446655440001";
const SEASON_2010 = "550e8400-e29b-41d4-a716-446655440002";
const JOB = "550e8400-e29b-41d4-a716-446655440010";
const PLAYER = "550e8400-e29b-41d4-a716-446655440020";

const SEASONS = [
  { seasonId: SEASON_2014, label: "2014" },
  { seasonId: SEASON_2010, label: "2010" },
];

const GERMANY_SUGGESTIONS = {
  nationalTeamId: TEAM,
  nationalTeamLabel: "Tyskland",
  type: "away" as const,
};

/** The Germany upload: side and kit type sure, season not. */
const germany: VisionJobResponse = {
  jobId: JOB,
  status: "ready",
  preselect: true,
  fieldPreselect: { nationalTeam: true, type: true },
  suggestions: { ...GERMANY_SUGGESTIONS, seasonSuggestions: SEASONS },
};

/** Lands a job on a fresh jersey and returns what Confirm would read. */
async function land(job: VisionJobResponse) {
  let session: CaptureSessionState = createCaptureSession(["file:///photos/front.jpg"]);
  const draftId = getActiveDraft(session).id;
  let identity: IdentityDraftState = EMPTY_IDENTITY_DRAFT_STATE;
  await landIdentityResult({
    job,
    targetDraftId: draftId,
    activeDraftId: () => draftId,
    accessToken: null,
    mutate: (change) => {
      session = change(session);
      return session;
    },
    patchIdentity: (_id, patch) => {
      identity = { ...identity, ...patch };
    },
    setSelectedSeasonLabel: vi.fn(),
    fetchSeasons: async () => undefined,
    manualEdits: () => ({}),
  });
  return { session, draftId, identity };
}

function block(
  session: CaptureSessionState,
  identity: IdentityDraftState,
  overrides: Partial<IdentityBlockInput> = {},
) {
  return resolveIdentityBlock({
    draft: getActiveDraft(session),
    visionOn: true,
    inFlight: false,
    filledByVision: identity.applied,
    suggestion: identity.suggestion?.suggestions ?? null,
    seasonOffer: identity.seasonOffer,
    ...overrides,
  });
}

describe("Confirm when Vision finds the team but not the season", () => {
  it("says Vision found the team, quietly, and offers the seasons with nothing chosen", async () => {
    const { session, identity } = await land(germany);
    const model = block(session, identity);

    expect(model.kind).toBe("season-missing");
    expect(model.label).toBe("Vision fandt holdet");
    expect(model.labelTone).toBe("secondary");
    expect(model.headline).toBe("Tyskland");
    expect(model.season).toBeNull();
    expect(model.detail).toBe("Ude");
    expect(model.pill?.label).toBe("Ret");
    expect(model.seasonOptions).toEqual(SEASONS);
    expect(getActiveDraft(session).seasonId).toBeNull();
  });

  it("asks for a season below the confidence threshold the same way, not as a guess", async () => {
    const { session, identity } = await land({
      ...germany,
      suggestions: { ...germany.suggestions, seasonId: SEASON_2014, seasonLabel: "2014" },
    });
    const model = block(session, identity);

    expect(identity.suggestion).toBeNull();
    expect(model.kind).toBe("season-missing");
    expect(model.seasonOptions).toEqual(SEASONS);
  });

  it("has no strip without suggestions", async () => {
    const { session, identity } = await land({ ...germany, suggestions: GERMANY_SUGGESTIONS });

    expect(block(session, identity).seasonOptions).toEqual([]);
  });

  it("drops the suggestions once the collector picks another team", async () => {
    const landed = await land(germany);
    const session = setDraftNationalTeam(landed.session, landed.draftId, OTHER_TEAM, "Brasilien");

    expect(block(session, landed.identity).seasonOptions).toEqual([]);
  });

  it("keeps Gem off with its own words until a season is chosen", async () => {
    const landed = await land(germany);
    let session = selectDraftSize(landed.session, landed.draftId, "m");
    session = selectDraftCondition(session, landed.draftId, 8);

    expect(confirmDockButton(block(session, landed.identity), copy.capture.confirm.save)).toEqual({
      label: "Vælg sæson for at gemme",
      waiting: true,
    });
    expect(
      confirmSaveEnabled({ draft: getActiveDraft(session), lowConfidencePending: false }),
    ).toBe(false);

    session = answerMissingSeason(session, landed.draftId, SEASON_2014, "2014");
    const model = block(session, landed.identity);

    expect(model.kind).toBe("resolved");
    expect(model.season).toBe("2014");
    expect(model.seasonOptions).toBeNull();
    // Vision found the team; the collector found the season.
    expect(model.label).toBe("Vision fandt holdet");
    expect(model.labelTone).toBe("secondary");
    expect(confirmDockButton(model, copy.capture.confirm.saveAndNext)).toEqual({
      label: "Gem og næste",
      waiting: false,
    });
    expect(
      confirmSaveEnabled({ draft: getActiveDraft(session), lowConfidencePending: false }),
    ).toBe(true);
  });

  it("keeps the player Vision read when the missing season is filled in", async () => {
    const landed = await land({
      ...germany,
      fieldPreselect: { ...germany.fieldPreselect, player: true },
      suggestions: { ...germany.suggestions, playerId: PLAYER, playerLabel: "Götze" },
    });
    const session = answerMissingSeason(landed.session, landed.draftId, SEASON_2014, "2014");

    expect(getActiveDraft(session).playerName).toBe("Götze");
  });

  it("still says Fundet af Vision when side and season are both found", async () => {
    const { session, identity } = await land({
      ...germany,
      fieldPreselect: { nationalTeam: true, season: true, type: true },
      suggestions: { ...GERMANY_SUGGESTIONS, seasonId: SEASON_2014, seasonLabel: "2014" },
    });
    const model = block(session, identity);

    expect(model.kind).toBe("resolved");
    expect(model.label).toBe("Fundet af Vision");
    expect(model.labelTone).toBe("success");
  });

  it("claims nothing for Vision on a team the collector chose by hand", () => {
    const base = createCaptureSession(["file:///photos/front.jpg"]);
    const session = setDraftClub(base, getActiveDraft(base).id, TEAM, "Arsenal");
    const model = block(session, EMPTY_IDENTITY_DRAFT_STATE);

    expect(model.kind).toBe("season-missing");
    expect(model.label).toBeNull();
    expect(model.seasonOptions).toEqual([]);
  });

  it("applies a pre-selected national team that comes alone", async () => {
    const { session } = await land({
      ...germany,
      fieldPreselect: { nationalTeam: true },
      suggestions: { nationalTeamId: TEAM, nationalTeamLabel: "Tyskland" },
    });

    expect(getActiveDraft(session).nationalTeamId).toBe(TEAM);
  });

  it("offers the seasons after Brug forslaget on an unsure team", async () => {
    const suggestions = { ...GERMANY_SUGGESTIONS, seasonSuggestions: SEASONS };
    const { session, identity } = await land({ jobId: JOB, status: "ready", suggestions });

    expect(block(session, identity).kind).toBe("low-confidence");
    expect(seasonOfferFromAccepted(suggestions)).toEqual({ sideId: TEAM, seasons: SEASONS });
  });
});

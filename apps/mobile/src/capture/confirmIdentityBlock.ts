import type { VisionSeasonSuggestion, VisionSuggestions } from "@kit/api-contract";

import { markPath } from "@/catalog/side-mark";
import { copy } from "@/locales";
import { canSave, catalogSideId } from "./captureSession";
import type { CaptureJerseyDraft, DraftSeasonOffer } from "./captureSessionTypes";

/**
 * The Identity block on the Confirm hub (design lock: Confirm and Save, Revision 2026-10-09,
 * items 2 to 4). It replaces the Data card, its donut and the green Vision banner.
 * Pure view-model: the component only draws what this returns.
 */

export type IdentityBlockKind =
  | "resolved"
  | "season-missing"
  | "in-flight"
  | "low-confidence"
  | "empty";
export type IdentityPillTone = "primary" | "secondary";
export type IdentityBlockAction = "open-data" | "apply-suggestion" | "choose-myself";

export type IdentityBlockInput = {
  draft: CaptureJerseyDraft;
  /** Vision is available to this collector: signed in and quota left. */
  visionOn: boolean;
  /** The free allowance for the month is spent, which is not the same as switched off. */
  visionUsedUp?: boolean;
  /** The read found no network, so Vision never saw the jersey. */
  unreached?: boolean;
  /** An identity read is running for this jersey. */
  inFlight: boolean;
  /** Vision (not the collector) filled the facts. */
  filledByVision: boolean;
  /** Pending suggest-only result, shown as a question. */
  suggestion: VisionSuggestions | null;
  /** Only when the identity result carries one. The adapter returns none today. */
  seasonAlternative?: string | null;
  /** Vision found a side but not its season (Revision 2026-12-02). */
  seasonOffer?: DraftSeasonOffer | null;
};

export type IdentityFactKey = "club" | "season" | "type";

export type IdentityBlockModel = {
  kind: IdentityBlockKind;
  label: string | null;
  labelTone: "success" | "secondary";
  headline: string;
  headlineTone: "primary" | "muted";
  /** Where the mark of the side in the headline is served; null without a side. */
  crestPath: string | null;
  /** Printed large beside the club. Null while unknown. */
  season: string | null;
  /**
   * Only while a known side has no season: the seasons to offer under it, best
   * first. Empty means one pill in the season slot instead of a strip.
   */
  seasonOptions: VisionSeasonSuggestion[] | null;
  /** The line under the club: kit type and player. */
  detail: string;
  /** In flight: one entry per fact, `null` value renders a placeholder bar. */
  facts: Array<{ key: IdentityFactKey; value: string | null }>;
  /** Trailing pill that opens the Data drill (resolved, empty). */
  pill: { label: string; tone: IdentityPillTone; action: IdentityBlockAction } | null;
  /** Low confidence: two pills under the guess. */
  actions: Array<{ label: string; tone: IdentityPillTone; action: IdentityBlockAction }>;
  accessibilityLabel: string;
};

const IDENTITY_FIELDS = ["clubId", "nationalTeamId", "seasonId", "type"] as const;

/** A suggestion is a pending question only when it carries identity facts. */
export function hasPendingLowConfidence(suggestion: VisionSuggestions | null | undefined): boolean {
  if (!suggestion) {
    return false;
  }
  return IDENTITY_FIELDS.some((field) => Boolean(suggestion[field]));
}

/**
 * Gem is on exactly when the Save rule holds (photo, club or national team, season, type,
 * size, condition). A pending low-confidence guess keeps it off until one pill is pressed.
 */
export function confirmSaveEnabled(input: {
  draft: CaptureJerseyDraft;
  lowConfidencePending: boolean;
}): boolean {
  return canSave(input.draft) && !input.lowConfidencePending;
}

function draftSide(draft: CaptureJerseyDraft): string | null {
  return draft.clubLabel ?? draft.nationalTeamLabel;
}

function draftType(draft: CaptureJerseyDraft): string | null {
  return draft.kitTypeSelected && draft.kitType ? copy.labels.kitType[draft.kitType] : null;
}

function draftPlayer(draft: CaptureJerseyDraft): string | null {
  const name = draft.playerName.trim();
  if (!name) {
    return null;
  }
  return draft.playerNumber ? `${name} ${draft.playerNumber}` : name;
}

function joinDetail(parts: Array<string | null | undefined>): string {
  return parts.filter((part): part is string => Boolean(part)).join(", ");
}

function speak(model: Omit<IdentityBlockModel, "accessibilityLabel" | "crestPath">): string {
  const pills = [model.pill, ...model.actions].filter(Boolean).map((pill) => pill?.label);
  return [model.label, model.headline, model.season, model.detail, ...pills]
    .filter(Boolean)
    .join(". ");
}

/** Why there is nothing to show, most specific first. */
function emptyLabel({ unreached, visionUsedUp, visionOn }: IdentityBlockInput): string {
  if (visionUsedUp) {
    return copy.capture.identity.visionUsedUp;
  }
  if (!visionOn) {
    return copy.capture.identity.visionOff;
  }
  return unreached ? copy.capture.identity.unreached : copy.capture.identity.notFound;
}

/** The dock button: its own words, and off, for as long as the season is missing. */
export function confirmDockButton(
  block: IdentityBlockModel,
  saveLabel: string,
): { label: string; waiting: boolean } {
  return block.kind === "season-missing"
    ? { label: copy.capture.confirm.chooseSeasonToSave, waiting: true }
    : { label: saveLabel, waiting: false };
}

export function resolveIdentityBlock(input: IdentityBlockInput): IdentityBlockModel {
  const { draft } = input;
  const side = draftSide(draft);
  const season = draft.seasonLabel;
  const type = draftType(draft);
  const player = draftPlayer(draft);
  // The offer counts only while the jersey still holds the side it was made for.
  const offer =
    input.seasonOffer && input.seasonOffer.sideId === catalogSideId(draft)
      ? input.seasonOffer
      : null;

  let base: Omit<IdentityBlockModel, "accessibilityLabel" | "crestPath">;

  if (input.inFlight) {
    base = {
      kind: "in-flight",
      label: copy.capture.identity.reading,
      labelTone: "secondary",
      headline: side ?? "",
      headlineTone: "primary",
      season,
      seasonOptions: null,
      detail: joinDetail([type, player]),
      facts: [
        { key: "club", value: side },
        { key: "season", value: season },
        { key: "type", value: type },
      ],
      pill: null,
      actions: [],
    };
  } else if (hasPendingLowConfidence(input.suggestion) && input.suggestion) {
    const guess = input.suggestion;
    const guessSide = guess.clubLabel ?? guess.nationalTeamLabel ?? side;
    const guessSeason = guess.seasonLabel ?? season;
    const seasonText =
      guessSeason && input.seasonAlternative
        ? copy.capture.identity.seasonChoice(guessSeason, input.seasonAlternative)
        : guessSeason;
    const guessType = guess.type ? copy.labels.kitType[guess.type] : type;
    base = {
      kind: "low-confidence",
      label: copy.capture.identity.unsure,
      labelTone: "secondary",
      headline: guessSide ? `${guessSide}?` : copy.capture.identity.emptyHeadline,
      headlineTone: "muted",
      // Two possible seasons are a sentence, not a printed figure.
      season: input.seasonAlternative ? null : guessSeason,
      seasonOptions: null,
      detail: joinDetail([input.seasonAlternative ? seasonText : null, guessType]),
      facts: [],
      pill: null,
      actions: [
        { label: copy.capture.identity.useSuggestion, tone: "primary", action: "apply-suggestion" },
        { label: copy.capture.identity.chooseMyself, tone: "secondary", action: "choose-myself" },
      ],
    };
  } else if (side && !draft.seasonId) {
    base = {
      kind: "season-missing",
      label: input.filledByVision ? copy.capture.identity.foundSide : null,
      labelTone: "secondary",
      headline: side,
      headlineTone: "primary",
      season: null,
      seasonOptions: offer?.seasons ?? [],
      detail: joinDetail([type, player]) || copy.capture.identity.seasonAndType,
      facts: [],
      pill: { label: copy.capture.identity.open, tone: "secondary", action: "open-data" },
      actions: [],
    };
  } else if (side) {
    base = {
      kind: "resolved",
      // Fundet af Vision only when Vision found the season too.
      label: input.filledByVision
        ? offer
          ? copy.capture.identity.foundSide
          : copy.capture.identity.found
        : null,
      labelTone: offer ? "secondary" : "success",
      headline: side,
      headlineTone: "primary",
      season,
      seasonOptions: null,
      detail: joinDetail([type, player]),
      facts: [],
      pill: { label: copy.capture.identity.open, tone: "secondary", action: "open-data" },
      actions: [],
    };
  } else {
    base = {
      kind: "empty",
      label: emptyLabel(input),
      labelTone: "secondary",
      headline: copy.capture.identity.emptyHeadline,
      headlineTone: "muted",
      season: null,
      seasonOptions: null,
      detail: "",
      facts: [],
      pill: { label: copy.capture.identity.choose, tone: "primary", action: "open-data" },
      actions: [],
    };
  }

  // A guess names its own side in the headline; otherwise the headline is the jersey's side.
  const guess = base.kind === "low-confidence" ? input.suggestion : null;
  const named = guess?.clubLabel || guess?.nationalTeamLabel ? guess : draft;
  return { ...base, crestPath: markPath(named), accessibilityLabel: speak(base) };
}

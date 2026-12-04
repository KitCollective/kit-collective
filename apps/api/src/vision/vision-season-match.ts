import {
  VISION_CONFIDENCE_PRESELECT,
  VISION_SEASON_SUGGESTION_CAP,
  type VisionSeasonSuggestion,
} from "@kit/api-contract";
import type { KitType } from "@kit/domain";
import type { IdentityVisionHints } from "./identity-vision-prompt.js";
import { type ObservableKitHit, scoreLabelMatch } from "./vision-kit-lock.js";

/** One catalog Kit of the identified side, as the model is asked to choose among. */
export type SideKitCandidate = ObservableKitHit & {
  design?: string | null;
};

export type CatalogMatchPick = {
  candidate: SideKitCandidate;
  /** The model's confidence in this pick, 0–1. */
  confidence: number;
};

/** The catalog look confirms the first look's season only by rating it above this. */
export const CATALOG_MATCH_CONFIRM_FLOOR = 0.5;
/** How far from the read year a side's nearest Kit may be before the catalog cannot judge. */
export const CATALOG_COVERAGE_YEARS = 2;
/** Above the prompt's "fairly sure" band: such a reading is not replaced from uncovering data. */
export const FIRST_LOOK_FIRM = 0.85;
/** A season label that starts the same as the read one ("2014" for "2014/15"). */
export const SAME_SEASON_FLOOR = 85;

const PRESELECT = VISION_CONFIDENCE_PRESELECT / 100;

export type CatalogSeasonLock = {
  seasonId: string;
  seasonLabel: string;
  /** Only when the side has one Kit of this season and type. */
  catalogKitId?: string;
  /** 0–100. */
  confidence: number;
};

export type CatalogMatchOutcome = {
  type: KitType;
  /** 0–100. */
  typeConfidence: number;
  lock?: CatalogSeasonLock;
};

function asSuggestion(candidate: SideKitCandidate): VisionSeasonSuggestion {
  return { seasonId: candidate.seasonId, label: candidate.seasonLabel };
}

function firstYear(label: string | undefined): number | undefined {
  const year = label?.match(/(?:19|20)\d{2}/)?.[0];
  return year ? Number(year) : undefined;
}

/**
 * Whether the side's catalog Kits can say anything about the shirt. A catalog
 * with a gap where the first look dated the shirt would only offer wrong kits.
 */
export function catalogCoversReading(
  candidates: readonly SideKitCandidate[],
  reading: { seasonId?: string; seasonHint?: string },
): boolean {
  if (reading.seasonId) {
    return candidates.some((row) => row.seasonId === reading.seasonId);
  }
  const read = firstYear(reading.seasonHint);
  if (read === undefined) {
    return true;
  }
  return candidates.some((row) => {
    const year = firstYear(row.seasonLabel);
    return year !== undefined && Math.abs(year - read) <= CATALOG_COVERAGE_YEARS;
  });
}

export function firmSeasonHint(hints: IdentityVisionHints): string | undefined {
  return (hints.fieldConfidence?.season ?? 0) >= FIRST_LOOK_FIRM ? hints.seasonHint : undefined;
}

export function firmKitType(hints: IdentityVisionHints): KitType | undefined {
  return (hints.fieldConfidence?.kitType ?? 0) >= FIRST_LOOK_FIRM ? hints.kitType : undefined;
}

export function isReadSeason(label: string, seasonHint: string): boolean {
  return scoreLabelMatch(label, seasonHint) >= SAME_SEASON_FLOOR;
}

/**
 * Whether the side's Kits may replace what the first look read. A firm season is
 * covered only by a Kit of that very season; a weaker one by a Kit nearby. A
 * firm kit type is covered only when such a Kit also has that type.
 */
export function catalogCoversFirstLook(
  candidates: readonly SideKitCandidate[],
  hints: IdentityVisionHints,
  seasonId?: string,
): { season: boolean; kitType: boolean } {
  const season = firmSeasonHint(hints);
  const covers = (rows: readonly SideKitCandidate[], mappedSeasonId?: string) =>
    season
      ? rows.some((row) => isReadSeason(row.seasonLabel, season))
      : rows.length > 0 &&
        catalogCoversReading(rows, { seasonId: mappedSeasonId, seasonHint: hints.seasonHint });
  const type = firmKitType(hints);
  return {
    season: covers(candidates, seasonId),
    kitType: !type || covers(candidates.filter((row) => row.type === type)),
  };
}

/** The seasons closest to the read year, as suggestions. */
export function nearestSeasonSuggestions(
  seasons: readonly VisionSeasonSuggestion[],
  seasonHint: string | undefined,
): VisionSeasonSuggestion[] {
  const read = firstYear(seasonHint);
  const distance = (row: VisionSeasonSuggestion) =>
    read === undefined ? 0 : Math.abs((firstYear(row.label) ?? Number.MAX_SAFE_INTEGER) - read);
  const ordered = [...seasons].sort(
    (left, right) => distance(left) - distance(right) || left.label.localeCompare(right.label),
  );
  return uniqueSeasonSuggestions(ordered);
}

/** Each season once, in the given order, no more than the screen offers. */
export function uniqueSeasonSuggestions(
  seasons: readonly VisionSeasonSuggestion[],
): VisionSeasonSuggestion[] {
  const bySeason = new Map<string, VisionSeasonSuggestion>();
  for (const row of seasons) {
    if (!bySeason.has(row.seasonId)) {
      bySeason.set(row.seasonId, row);
    }
  }
  return [...bySeason.values()].slice(0, VISION_SEASON_SUGGESTION_CAP);
}

/**
 * What the model's ranked picks say about kit type and season. The catalog look
 * never pre-selects a season by its own certainty: it either confirms the season
 * the first look read with confidence, or leaves the collector to pick one.
 */
export function resolveCatalogMatch(
  picks: readonly CatalogMatchPick[],
  candidates: readonly SideKitCandidate[],
  firstLook: { seasonId?: string; seasonConfidence?: number },
): CatalogMatchOutcome | null {
  const firstLookConfidence = firstLook.seasonConfidence ?? 0;
  const confirming =
    firstLookConfidence >= VISION_CONFIDENCE_PRESELECT
      ? picks.find(
          (pick) =>
            pick.candidate.seasonId === firstLook.seasonId &&
            pick.confidence > CATALOG_MATCH_CONFIRM_FLOOR,
        )
      : undefined;
  const chosen = confirming ?? picks[0];
  if (!chosen) {
    return null;
  }
  const { type, seasonId, seasonLabel } = chosen.candidate;
  const agreed = picks.length > 1 && picks.every((pick) => pick.candidate.type === type);
  const typeConfidence = Math.round(
    (agreed ? Math.max(chosen.confidence, PRESELECT) : chosen.confidence) * 100,
  );
  if (!confirming) {
    return { type, typeConfidence };
  }

  const sameKit = candidates.filter((row) => row.seasonId === seasonId && row.type === type);
  return {
    type,
    typeConfidence,
    lock: {
      seasonId,
      seasonLabel,
      catalogKitId: sameKit.length === 1 ? sameKit[0]?.kitId : undefined,
      confidence: firstLookConfidence,
    },
  };
}

/**
 * Up to three seasons to offer: the picks, best first, then the season the first
 * look read. Only seasons with a candidate Kit are ever offered.
 */
export function seasonSuggestionsFrom(
  picks: readonly CatalogMatchPick[],
  candidates: readonly SideKitCandidate[],
  firstLookSeasonId?: string,
): VisionSeasonSuggestion[] {
  const firstLook = candidates.find((row) => row.seasonId === firstLookSeasonId);
  const ordered = [...picks.map((pick) => pick.candidate), ...(firstLook ? [firstLook] : [])];
  return uniqueSeasonSuggestions(ordered.map(asSuggestion));
}

import type { VisionSeasonSuggestion } from "@kit/api-contract";
import type { KitType } from "@kit/domain";

export type VisionFieldConfidences = {
  overall: number;
  club?: number;
  nationalTeam?: number;
  season?: number;
  kitType?: number;
  player?: number;
  badge?: number;
};

export type VisionInferenceResult = {
  clubId?: string;
  nationalTeamId?: string;
  seasonId?: string;
  /** Seasons to offer while the season is not certain. Each has a catalog Kit for the side. */
  seasonSuggestions?: VisionSeasonSuggestion[];
  catalogKitId?: string;
  type?: KitType;
  playerId?: string;
  playerNumber?: string;
  patchId?: string;
  /** Raw model club hint — used to detect catalog miss when clubId and catalogKitId are absent. */
  clubHint?: string;
  /** Observable manufacturer+sponsor kit hits used at map time. */
  kitHitCount?: number;
  visionRaw?: string;
  confidences?: VisionFieldConfidences;
  latencyMs?: number;
  model?: string;
};

export type VisionIdentityPhotoInput = {
  photoId?: string;
  role?: string;
  bytes: Uint8Array;
};

export type VisionGroupingPhotoInput = {
  photoId: string;
  bytes: Uint8Array;
};

export type VisionGroupingOptions = {
  priorGroups?: Array<{ photoIds: string[] }>;
  /** The piles so far while a large pile is still being sorted (see `groupInChunks`). */
  onPiles?: (groups: Array<{ photoIds: string[]; confidence: number }>) => Promise<void> | void;
  /** New photos per model call; a job fed in batches asks one call at a time. */
  chunkSize?: number;
};

export type VisionGroupingInferenceResult = {
  groups: Array<{ photoIds: string[]; confidence: number }>;
  latencyMs?: number;
  model?: string;
};

/** Who the Vision job is for. */
export type VisionCallContext = {
  userId: string;
};

export type VisionAdapter = {
  infer(
    photos: VisionIdentityPhotoInput[],
    context?: VisionCallContext,
  ): Promise<VisionInferenceResult | null>;
  inferGrouping?(
    photos: VisionGroupingPhotoInput[],
    options?: VisionGroupingOptions,
    context?: VisionCallContext,
  ): Promise<VisionGroupingInferenceResult | null>;
};

export const VISION_ADAPTER = Symbol("VISION_ADAPTER");

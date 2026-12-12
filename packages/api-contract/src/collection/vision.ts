import { KIT_TYPES, PHOTO_ROLES, VISION_MATCHER_JERSEY_CAP } from "@kit/domain";
import { z } from "zod";
import {
  VISION_JOB_KINDS,
  VISION_JOB_STATUSES,
  type VisionJobKind,
  type VisionJobStatus,
  visionGroupingSuggestionsSchema,
} from "./vision-grouping.js";

export { VISION_JOB_STATUSES, type VisionJobStatus };

/** Collector action on a Vision suggestion (VisionLog.userAction). */
export const VISION_USER_ACTIONS = ["accepted", "edited", "ignored"] as const;
export type VisionUserAction = (typeof VISION_USER_ACTIONS)[number];

/** tech-stack.md §6: ≥70% preselect, 50–69% suggest-only, else ignore. */
export const VISION_CONFIDENCE_PRESELECT = 70;
export const VISION_CONFIDENCE_SUGGEST = 50;

/** Coarse per-IP cap for unsigned first-session Vision suggest (in-memory throttle). */
export const UNSIGNED_VISION_SUGGEST_CAP = 20;

export { VISION_MATCHER_JERSEY_CAP };

/** Most seasons offered on Confirm when Vision is not certain of the season. */
export const VISION_SEASON_SUGGESTION_CAP = 3;

/** One season the collector can pick. It has a catalog Kit for the suggested side. */
export const visionSeasonSuggestionSchema = z
  .object({
    seasonId: z.string().uuid(),
    /** The catalog's own season label ("2023/24", or a year for a national team). */
    label: z.string().min(1),
  })
  .strict();

export const visionSuggestPhotoSchema = z
  .object({
    role: z.enum(PHOTO_ROLES),
    contentBase64: z.string().min(1),
  })
  .strict();

export const visionSuggestRequestSchema = z
  .object({
    draftId: z.string().uuid().optional(),
    photos: z.array(visionSuggestPhotoSchema).min(1),
  })
  .strict();

export const visionFieldPreselectSchema = z
  .object({
    club: z.boolean().optional(),
    nationalTeam: z.boolean().optional(),
    season: z.boolean().optional(),
    type: z.boolean().optional(),
    player: z.boolean().optional(),
    badge: z.boolean().optional(),
  })
  .strict();

export const visionSuggestResponseSchema = z
  .object({
    jobId: z.string().uuid(),
  })
  .strict();

export const visionSuggestionsSchema = z
  .object({
    clubId: z.string().uuid().optional(),
    nationalTeamId: z.string().uuid().optional(),
    seasonId: z.string().uuid().optional(),
    catalogKitId: z.string().uuid().optional(),
    type: z.enum(KIT_TYPES).optional(),
    clubLabel: z.string().min(1).optional(),
    nationalTeamLabel: z.string().min(1).optional(),
    seasonLabel: z.string().min(1).optional(),
    /** Best first. Sent only with a side, and only while the season is not pre-selected. */
    seasonSuggestions: z
      .array(visionSeasonSuggestionSchema)
      .min(1)
      .max(VISION_SEASON_SUGGESTION_CAP)
      .optional(),
    playerId: z.string().uuid().optional(),
    playerLabel: z.string().min(1).optional(),
    playerNumber: z.string().min(1).optional(),
    patchId: z.string().uuid().optional(),
    patchLabel: z.string().min(1).optional(),
  })
  .strict();

export const visionJobResponseSchema = z
  .object({
    jobId: z.string().uuid(),
    status: z.enum(VISION_JOB_STATUSES),
    kind: z.enum(VISION_JOB_KINDS).optional(),
    /** When true (≥70% overall), legacy clients may pre-select all suggested fields. */
    preselect: z.boolean().optional(),
    /** Per-field preselect: ≥70% + catalog hit for that field. */
    fieldPreselect: visionFieldPreselectSchema.optional(),
    /** True when the model hinted a club (`clubHint` or `clubHintAlts`) but the catalog mapper found neither a Club nor a Kit. */
    catalogMiss: z.boolean().optional(),
    /** False when a national-team hint missed catalog coverage; omit when the side likely exists. */
    catalogLikely: z.boolean().optional(),
    /** Raw model club hint when `catalogMiss` — editable search seed, not a catalog id. */
    clubHint: z.string().min(1).optional(),
    /** Raw model national-team hint when `catalogMiss` — editable search seed, not a catalog id. */
    nationalTeamHint: z.string().min(1).optional(),
    suggestions: visionSuggestionsSchema.optional(),
    /**
     * A grouping job's piles. On `ready` the final piles; on `pending` the piles a large
     * grouping has found so far (they only grow, and no photo moves to another pile).
     */
    grouping: visionGroupingSuggestionsSchema.optional(),
  })
  .strict();

export {
  VISION_JOB_TYPE_OF_KIND,
  VISION_JOB_TYPES,
  type VisionJobType,
} from "./vision-grouping.js";
export { VISION_JOB_KINDS, type VisionJobKind };

export const visionLogRequestSchema = z
  .object({
    jobId: z.string().uuid(),
    action: z.enum(VISION_USER_ACTIONS),
    clubId: z.string().uuid().optional(),
    nationalTeamId: z.string().uuid().optional(),
    seasonId: z.string().uuid().optional(),
    catalogKitId: z.string().uuid().nullable().optional(),
    type: z.enum(KIT_TYPES).optional(),
    userJerseyId: z.string().uuid().optional(),
  })
  .strict();

export const visionLogResponseSchema = z
  .object({
    logged: z.literal(true),
  })
  .strict();

export type VisionSuggestPhoto = z.infer<typeof visionSuggestPhotoSchema>;
export type VisionFieldPreselect = z.infer<typeof visionFieldPreselectSchema>;
export type VisionSuggestRequest = z.infer<typeof visionSuggestRequestSchema>;
export type VisionSuggestResponse = z.infer<typeof visionSuggestResponseSchema>;
export type VisionSuggestions = z.infer<typeof visionSuggestionsSchema>;
export type VisionSeasonSuggestion = z.infer<typeof visionSeasonSuggestionSchema>;
export type VisionJobResponse = z.infer<typeof visionJobResponseSchema>;
export type VisionLogRequest = z.infer<typeof visionLogRequestSchema>;
export type VisionLogResponse = z.infer<typeof visionLogResponseSchema>;

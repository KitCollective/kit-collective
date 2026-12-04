import {
  JERSEY_SIZES,
  KIT_TYPES,
  MAX_USER_JERSEY_PHOTOS,
  PHOTO_SOURCES,
  USER_JERSEY_PHOTO_ROLES,
  validateJerseyPhotos,
} from "@kit/domain";
import { z } from "zod";
import { catalogSideXorIssue } from "../catalog/side.js";
import { jerseyConditionSchema } from "./condition.js";
import { jerseyVisibilityFromColumns, jerseyVisibilitySchema } from "./visibility.js";

export const collectionSavePhotoSchema = z
  .object({
    role: z.enum(USER_JERSEY_PHOTO_ROLES),
    source: z.enum(PHOTO_SOURCES),
    contentBase64: z.string().min(1),
    label: z.string().optional(),
  })
  .strict()
  .superRefine((photo, ctx) => {
    const label = photo.label?.trim();
    if (label && photo.role !== "other") {
      ctx.addIssue({
        code: "custom",
        message: "label is only allowed when role is other",
      });
    }
  });

export const collectionSaveRequestSchema = z
  .object({
    draftId: z.string().uuid().optional(),
    /** Client-started Vision job — Save must not enqueue a duplicate. */
    visionJobId: z.string().uuid().optional(),
    clubId: z.string().uuid().optional(),
    nationalTeamId: z.string().uuid().optional(),
    seasonId: z.string().uuid(),
    catalogKitId: z.string().uuid().nullable().optional(),
    type: z.enum(KIT_TYPES),
    size: z.enum(JERSEY_SIZES),
    condition: jerseyConditionSchema,
    photos: z.array(collectionSavePhotoSchema).min(1).max(MAX_USER_JERSEY_PHOTOS),
    playerId: z.string().uuid().optional(),
    patchIds: z.array(z.string().uuid()).max(1).optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    catalogSideXorIssue(ctx, body.clubId, body.nationalTeamId, true);
    const error = validateJerseyPhotos(body.photos);
    if (error === "duplicate_universal_role") {
      ctx.addIssue({
        code: "custom",
        message: "duplicate universal photo role",
        path: ["photos"],
      });
    }
    if (error === "label_on_universal_role") {
      ctx.addIssue({
        code: "custom",
        message: "label is only allowed when role is other",
        path: ["photos"],
      });
    }
  });

export const collectionJerseyPhotoSchema = z
  .object({
    id: z.string().uuid(),
    role: z.enum(USER_JERSEY_PHOTO_ROLES),
    source: z.enum(PHOTO_SOURCES),
    objectKey: z.string().min(1),
    photoUrl: z.string().min(1),
    ocrStatus: z.literal("none"),
    label: z.string().nullable().optional(),
  })
  .strict()
  .superRefine((photo, ctx) => {
    const label = photo.label?.trim();
    if (label && photo.role !== "other") {
      ctx.addIssue({
        code: "custom",
        message: "label is only allowed when role is other",
      });
    }
  });

export const collectionJerseyPatchSchema = z
  .object({
    id: z.string().uuid(),
    label: z.string().min(1),
  })
  .strict();

export const collectionJerseySquadPlayerSchema = z
  .object({
    id: z.string().uuid(),
    label: z.string().min(1),
  })
  .strict();

export const collectionJerseySchema = z
  .object({
    id: z.string().uuid(),
    clubId: z.string().uuid().nullable(),
    nationalTeamId: z.string().uuid().nullable(),
    seasonId: z.string().uuid(),
    countryId: z.string().uuid(),
    leagueId: z.string().uuid().nullable(),
    catalogKitId: z.string().uuid().nullable(),
    type: z.enum(KIT_TYPES),
    size: z.enum(JERSEY_SIZES),
    condition: jerseyConditionSchema,
    countryLabel: z.string().min(1),
    leagueLabel: z.string().min(1).nullable(),
    clubLabel: z.string().min(1).nullable(),
    nationalTeamLabel: z.string().min(1).nullable(),
    seasonLabel: z.string().min(1),
    squadPlayers: z.array(collectionJerseySquadPlayerSchema),
    playerId: z.string().uuid().nullable().optional(),
    playerLabel: z.string().min(1).nullable().optional(),
    playerNumber: z.string().nullable().optional(),
    patches: z.array(collectionJerseyPatchSchema).optional(),
    photos: z.array(collectionJerseyPhotoSchema).min(1).max(MAX_USER_JERSEY_PHOTOS),
    biddingEnabled: z.boolean(),
    private: z.boolean(),
    /** Jersey visibility, read from the two columns above. Only on the owner's own jersey. */
    visibility: jerseyVisibilitySchema.optional(),
    /**
     * Hidden by Staff (ADR-0074): other Collectors do not see it, whatever its visibility. Only on
     * the owner's own jersey.
     */
    hiddenByStaff: z.boolean().optional(),
    // Owner only: another Collector never gets these two.
    signed: z.boolean().optional(),
    /** The story, saved in the UserJersey's notes. */
    notes: z.string().nullable().optional(),
    /** The Club or NationalTeam mark a Collector may see. Only on the owner's list. */
    markUrl: z.string().min(1).optional(),
    unansweredBidCount: z.number().int().nonnegative().optional(),
    // Present on the owner's list whenever unansweredBidCount > 0 (KIT-287).
    /** Time of the latest unanswered Bud. */
    unansweredBidLatestAt: z.string().datetime({ offset: true }).optional(),
    /** Initials of up to two distinct bidders, the one with the latest Bud first. */
    unansweredBidderInitials: z.array(z.string().min(1)).min(1).max(2).optional(),
    /** The Conversation id when every unanswered Bud comes from one collector, else null. */
    unansweredBidConversationId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .superRefine((jersey, ctx) => {
    catalogSideXorIssue(ctx, jersey.clubId, jersey.nationalTeamId, true);
    if (jersey.clubId && !jersey.clubLabel) {
      ctx.addIssue({
        code: "custom",
        message: "clubLabel is required when clubId is set",
        path: ["clubLabel"],
      });
    }
    if (jersey.nationalTeamId && !jersey.nationalTeamLabel) {
      ctx.addIssue({
        code: "custom",
        message: "nationalTeamLabel is required when nationalTeamId is set",
        path: ["nationalTeamLabel"],
      });
    }
    if (jersey.visibility && jersey.visibility !== jerseyVisibilityFromColumns(jersey)) {
      ctx.addIssue({
        code: "custom",
        message: "visibility must match private and biddingEnabled",
        path: ["visibility"],
      });
    }
  });

export const collectionSaveResponseSchema = z
  .object({
    jersey: collectionJerseySchema,
    /** Vision job id when Save started or reused one — client can reconcile userAction. */
    visionJobId: z.string().uuid().optional(),
  })
  .strict();

export type CollectionSavePhoto = z.infer<typeof collectionSavePhotoSchema>;
export type CollectionSaveRequest = z.infer<typeof collectionSaveRequestSchema>;
export type CollectionJerseyPhoto = z.infer<typeof collectionJerseyPhotoSchema>;
export type CollectionJerseyPatch = z.infer<typeof collectionJerseyPatchSchema>;
export type CollectionJerseySquadPlayer = z.infer<typeof collectionJerseySquadPlayerSchema>;
export type CollectionJersey = z.infer<typeof collectionJerseySchema>;
export type CollectionSaveResponse = z.infer<typeof collectionSaveResponseSchema>;

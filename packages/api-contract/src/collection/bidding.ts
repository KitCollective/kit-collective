import { JERSEY_SIZES, KIT_TYPES } from "@kit/domain";
import { z } from "zod";
import { jerseyConditionSchema } from "./condition.js";
import { collectionJerseyPatchSchema, collectionJerseyPhotoSchema } from "./save.js";

export const collectionBiddingPatchSchema = z
  .object({
    biddingEnabled: z.boolean(),
  })
  .strict();

export type CollectionBiddingPatch = z.infer<typeof collectionBiddingPatchSchema>;

export const collectionPrivatePatchSchema = z
  .object({
    private: z.boolean(),
  })
  .strict();

export type CollectionPrivatePatch = z.infer<typeof collectionPrivatePatchSchema>;

function requireOneSide(
  jersey: { clubId?: string | null; nationalTeamId?: string | null },
  ctx: z.RefinementCtx,
): void {
  const hasClub = typeof jersey.clubId === "string";
  const hasNationalTeam = typeof jersey.nationalTeamId === "string";
  if (hasClub === hasNationalTeam) {
    ctx.addIssue({
      code: "custom",
      message: "Exactly one of clubId or nationalTeamId is required",
      path: hasClub ? ["nationalTeamId"] : ["clubId"],
    });
  }
}

const discoverJerseyObject = z
  .object({
    id: z.string().uuid(),
    clubId: z.string().uuid().nullable().optional(),
    nationalTeamId: z.string().uuid().nullable().optional(),
    seasonId: z.string().uuid(),
    type: z.enum(KIT_TYPES),
    clubLabel: z.string().min(1),
    seasonLabel: z.string().min(1),
    ownerHandle: z.string().min(1),
    size: z.enum(JERSEY_SIZES),
    photos: z.array(collectionJerseyPhotoSchema).min(1),
  })
  .strict();

export const collectionDiscoverJerseySchema = discoverJerseyObject.superRefine(requireOneSide);

export type CollectionDiscoverJersey = z.infer<typeof collectionDiscoverJerseySchema>;

export const collectionDiscoverJerseysSchema = z
  .object({
    jerseys: z.array(collectionDiscoverJerseySchema),
  })
  .strict();

export type CollectionDiscoverJerseys = z.infer<typeof collectionDiscoverJerseysSchema>;

export const collectionDiscoverHomeClubSchema = z
  .object({
    clubId: z.string().uuid(),
    clubLabel: z.string().min(1),
  })
  .strict();

export type CollectionDiscoverHomeClub = z.infer<typeof collectionDiscoverHomeClubSchema>;

export const collectionDiscoverHomeNationalTeamSchema = z
  .object({
    nationalTeamId: z.string().uuid(),
    nationalTeamLabel: z.string().min(1),
  })
  .strict();

export type CollectionDiscoverHomeNationalTeam = z.infer<
  typeof collectionDiscoverHomeNationalTeamSchema
>;

export const collectionDiscoverHomeCollectorSchema = z
  .object({
    handle: z.string().min(1),
    initial: z.string().min(1),
    avatarUrl: z.string().min(1).nullable(),
  })
  .strict();

export type CollectionDiscoverHomeCollector = z.infer<typeof collectionDiscoverHomeCollectorSchema>;

const discoverCopyCountSchema = z.number().int().nonnegative();

export const collectionDiscoverHomeSchema = z
  .object({
    clubs: z
      .array(collectionDiscoverHomeClubSchema.extend({ jerseyCount: discoverCopyCountSchema }))
      .optional(),
    nationalTeams: z
      .array(
        collectionDiscoverHomeNationalTeamSchema.extend({ jerseyCount: discoverCopyCountSchema }),
      )
      .optional(),
    openForBid: z.array(collectionDiscoverJerseySchema).optional(),
    /** `false` when the requester has turned off suggestions from their own collection. */
    personalised: z.boolean().optional(),
    /** Jerseys the requester has opened, latest first. Absent while nothing is remembered. */
    recentlySeen: z.array(collectionDiscoverJerseySchema).optional(),
    collectors: z
      .array(
        collectionDiscoverHomeCollectorSchema.extend({
          jerseyCount: discoverCopyCountSchema,
          openForBidCount: discoverCopyCountSchema,
        }),
      )
      .optional(),
    moreJerseys: z.array(collectionDiscoverJerseySchema).optional(),
  })
  .strict();

export type CollectionDiscoverHome = z.infer<typeof collectionDiscoverHomeSchema>;

/** What a card on a Club or NationalTeam page shows beyond the grid's own facts. */
export const collectionDiscoverCardSchema = z
  .object({
    openForBid: z.boolean(),
    playerLabel: z.string().min(1).nullable(),
    playerNumber: z.string().nullable(),
    /** The owner's city when they share it (Vis by), else their country; null when neither. */
    ownerLocation: z.string().min(1).nullable(),
  })
  .strict();

export type CollectionDiscoverCard = z.infer<typeof collectionDiscoverCardSchema>;

export const collectionDiscoverDrillJerseySchema = discoverJerseyObject
  .extend({ card: collectionDiscoverCardSchema.optional() })
  .superRefine(requireOneSide);

export type CollectionDiscoverDrillJersey = z.infer<typeof collectionDiscoverDrillJerseySchema>;

export const collectionDiscoverCatalogDrillSchema = z
  .object({
    kind: z.enum(["club", "national_team", "player", "kit"]),
    id: z.string().uuid(),
    title: z.string().min(1),
    count: z.number().int().min(0),
    jerseys: z.array(collectionDiscoverDrillJerseySchema),
  })
  .strict()
  .superRefine((drill, ctx) => {
    // Only the Club and NationalTeam pages print these, and there every jersey has them.
    const expectsCard = drill.kind === "club" || drill.kind === "national_team";
    drill.jerseys.forEach((jersey, index) => {
      if ((jersey.card !== undefined) !== expectsCard) {
        ctx.addIssue({
          code: "custom",
          message: expectsCard ? "card is required on this page" : "card is not part of this page",
          path: ["jerseys", index, "card"],
        });
      }
    });
  });

export type CollectionDiscoverCatalogDrill = z.infer<typeof collectionDiscoverCatalogDrillSchema>;

export const collectionDiscoverTypeaheadClubSchema = collectionDiscoverHomeClubSchema.extend({
  jerseyCount: discoverCopyCountSchema,
});

export type CollectionDiscoverTypeaheadClub = z.infer<typeof collectionDiscoverTypeaheadClubSchema>;

export const collectionDiscoverTypeaheadNationalTeamSchema =
  collectionDiscoverHomeNationalTeamSchema.extend({
    jerseyCount: discoverCopyCountSchema,
  });

export type CollectionDiscoverTypeaheadNationalTeam = z.infer<
  typeof collectionDiscoverTypeaheadNationalTeamSchema
>;

export const collectionDiscoverTypeaheadKitSchema = z
  .object({
    kitId: z.string().uuid(),
    label: z.string().min(1),
    jerseyCount: discoverCopyCountSchema,
    photo: collectionJerseyPhotoSchema.nullable(),
  })
  .strict();

export type CollectionDiscoverTypeaheadKit = z.infer<typeof collectionDiscoverTypeaheadKitSchema>;

export const collectionDiscoverTypeaheadPlayerSchema = z
  .object({
    playerId: z.string().uuid(),
    playerLabel: z.string().min(1),
    jerseyCount: discoverCopyCountSchema,
    number: z.number().int().nullable(),
  })
  .strict();

export type CollectionDiscoverTypeaheadPlayer = z.infer<
  typeof collectionDiscoverTypeaheadPlayerSchema
>;

export const collectionDiscoverTypeaheadCollectorSchema =
  collectionDiscoverHomeCollectorSchema.extend({
    jerseyCount: discoverCopyCountSchema,
  });

export type CollectionDiscoverTypeaheadCollector = z.infer<
  typeof collectionDiscoverTypeaheadCollectorSchema
>;

export const collectionDiscoverTypeaheadSchema = z
  .object({
    clubs: z.array(collectionDiscoverTypeaheadClubSchema).optional(),
    nationalTeams: z.array(collectionDiscoverTypeaheadNationalTeamSchema).optional(),
    kits: z.array(collectionDiscoverTypeaheadKitSchema).optional(),
    players: z.array(collectionDiscoverTypeaheadPlayerSchema).optional(),
    collectors: z.array(collectionDiscoverTypeaheadCollectorSchema).optional(),
    jerseys: z.array(collectionDiscoverJerseySchema).optional(),
  })
  .strict();

export type CollectionDiscoverTypeahead = z.infer<typeof collectionDiscoverTypeaheadSchema>;

export const collectionPeerJerseySchema = z
  .object({
    id: z.string().uuid(),
    clubId: z.string().uuid().nullable().optional(),
    nationalTeamId: z.string().uuid().nullable().optional(),
    seasonId: z.string().uuid(),
    type: z.enum(KIT_TYPES),
    clubLabel: z.string().min(1),
    seasonLabel: z.string().min(1),
    ownerHandle: z.string().min(1),
    ownerId: z.string().uuid(),
    ownerInitial: z.string().min(1),
    biddingEnabled: z.boolean(),
    size: z.enum(JERSEY_SIZES),
    condition: jerseyConditionSchema,
    playerLabel: z.string().min(1).nullable(),
    playerNumber: z.string().nullable(),
    patches: z.array(collectionJerseyPatchSchema),
    /** Null unless the owner has Vis by on and a city set. */
    ownerCity: z.string().min(1).nullable(),
    /** The owner's non-private UserJerseys. */
    ownerJerseyCount: z.number().int().nonnegative(),
    photos: z.array(collectionJerseyPhotoSchema).min(1),
    /**
     * The requester's own pending Bud on this UserJersey, or null. Never another Collector's Bud;
     * an accepted or declined Bud is not pending.
     */
    myPendingBid: z
      .object({
        amountDkk: z.number().int().min(1),
        conversationId: z.string().uuid(),
      })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((jersey, ctx) => {
    const hasClub = typeof jersey.clubId === "string";
    const hasNationalTeam = typeof jersey.nationalTeamId === "string";
    if (hasClub === hasNationalTeam) {
      ctx.addIssue({
        code: "custom",
        message: "Exactly one of clubId or nationalTeamId is required",
        path: hasClub ? ["nationalTeamId"] : ["clubId"],
      });
    }
  });

export type CollectionPeerJersey = z.infer<typeof collectionPeerJerseySchema>;

/** The longest Bid note, counted as the app's text field counts it (UTF-16 units). */
export const MAX_BID_NOTE_LENGTH = 280;

export const collectionSendBidRequestSchema = z
  .object({
    amountDkk: z.number().int().min(1),
    /** Stored on the Bid itself; empty or only spaces is no note. */
    bidNote: z.string().trim().max(MAX_BID_NOTE_LENGTH).optional(),
  })
  .strict();

export type CollectionSendBidRequest = z.infer<typeof collectionSendBidRequestSchema>;

export const collectionSendBidResponseSchema = z
  .object({
    conversationId: z.string().uuid(),
    messageId: z.string().uuid(),
  })
  .strict();

export type CollectionSendBidResponse = z.infer<typeof collectionSendBidResponseSchema>;

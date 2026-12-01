import { z } from "zod";

/**
 * Jersey visibility (CONTEXT.md): the one choice an owner makes about a UserJersey. It is not
 * stored as its own field: it reads `private` and `bidding_enabled`.
 */
export const JERSEY_VISIBILITIES = ["private", "visible", "open_for_bids"] as const;

export const jerseyVisibilitySchema = z.enum(JERSEY_VISIBILITIES);

export type JerseyVisibility = z.infer<typeof jerseyVisibilitySchema>;

export type JerseyVisibilityColumns = { private: boolean; biddingEnabled: boolean };

const COLUMNS: Record<JerseyVisibility, JerseyVisibilityColumns> = {
  private: { private: true, biddingEnabled: false },
  visible: { private: false, biddingEnabled: false },
  open_for_bids: { private: false, biddingEnabled: true },
};

/** The two stored columns for a step. */
export function jerseyVisibilityColumns(visibility: JerseyVisibility): JerseyVisibilityColumns {
  return { ...COLUMNS[visibility] };
}

/**
 * The step two stored columns stand for. The pair (true, true) is not a state and the database
 * refuses it; read anyway, it is private, so a jersey is never shown by mistake.
 */
export function jerseyVisibilityFromColumns(columns: JerseyVisibilityColumns): JerseyVisibility {
  if (columns.private) {
    return "private";
  }
  return columns.biddingEnabled ? "open_for_bids" : "visible";
}

export const collectionVisibilityPatchSchema = z
  .object({
    visibility: jerseyVisibilitySchema,
  })
  .strict();

export type CollectionVisibilityPatch = z.infer<typeof collectionVisibilityPatchSchema>;

import { LABEL_LOCALES, LABEL_SOURCES } from "@kit/domain";
import { z } from "zod";

/** An alias of a catalog record, and who added it in Admin when an applied proposal did (ticket 48). */
export const adminCatalogAliasSchema = z
  .object({
    id: z.string().uuid(),
    text: z.string().min(1),
    locale: z.enum(LABEL_LOCALES),
    source: z.enum(LABEL_SOURCES),
    createdAt: z.string().datetime(),
    /** The Staff member who applied the proposal that added it; null for a seeded alias. */
    appliedBy: z
      .object({
        id: z.string().uuid(),
        handle: z.string().nullable(),
        email: z.string().nullable(),
        at: z.string().datetime(),
      })
      .strict()
      .nullable(),
  })
  .strict();

export type AdminCatalogAlias = z.infer<typeof adminCatalogAliasSchema>;

export const adminCatalogAliasListSchema = z
  .object({ rows: z.array(adminCatalogAliasSchema) })
  .strict();

export type AdminCatalogAliasList = z.infer<typeof adminCatalogAliasListSchema>;

export const adminCatalogAliasRemoveSchema = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();

export type AdminCatalogAliasRemove = z.infer<typeof adminCatalogAliasRemoveSchema>;

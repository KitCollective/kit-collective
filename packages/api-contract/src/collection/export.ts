import { z } from "zod";

/** The file formats a Collector can take their own jerseys in. */
export const collectionExportFormatSchema = z.enum(["pdf", "csv"]);

export type CollectionExportFormat = z.infer<typeof collectionExportFormatSchema>;

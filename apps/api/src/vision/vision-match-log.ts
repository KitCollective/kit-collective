import { type Db, visionLog, visionMatchLog } from "@kit/db";
import { and, eq } from "drizzle-orm";
import { type CatalogEmbedder, embedTexts } from "../catalog/catalog-embedding.js";
import { parseVisionReadText, visionReadMatchText } from "../catalog/vision-read-text.js";

export type ConfirmedMatch = {
  userId: string;
  visionJobId: string;
  catalogKitId: string;
  /** Vision's read fields; anything but the allowed fields is refused before it is embedded. */
  read: unknown;
};

/**
 * Logs a match the Collector confirmed: the vector of Vision's read text and the catalog Kit it
 * was (ADR-0093). The read text itself is not stored. Exposed for ENG-39, which calls it from the
 * Collector's confirm; the row goes with the Vision job and with the account.
 */
export async function logConfirmedMatch(
  db: Db,
  embedder: CatalogEmbedder,
  match: ConfirmedMatch,
): Promise<{ id: string }> {
  const text = visionReadMatchText(parseVisionReadText(match.read));
  const [job] = await db
    .select({ id: visionLog.id })
    .from(visionLog)
    .where(and(eq(visionLog.id, match.visionJobId), eq(visionLog.userId, match.userId)));
  if (!job) {
    throw new Error("The confirmed match is not this Collector's Vision job");
  }
  const [vector] = await embedTexts(embedder, [text]);
  const [row] = await db
    .insert(visionMatchLog)
    .values({
      userId: match.userId,
      visionJobId: match.visionJobId,
      catalogKitId: match.catalogKitId,
      model: embedder.model,
      modelVersion: embedder.modelVersion,
      embedding: vector!,
    })
    .returning({ id: visionMatchLog.id });
  return row!;
}

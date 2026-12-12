import type { Db } from "@kit/db";
import { type SQL, sql } from "drizzle-orm";
import { type CatalogEmbedder, embedTexts } from "./catalog-embedding.js";
import {
  parseVisionReadText,
  type VisionReadText,
  visionReadMatchText,
} from "./vision-read-text.js";

export type CatalogKitMatch = { kitId: string; score: number };

export type CatalogKitSearchOptions = {
  /** Cosine similarity a kit must reach to be suggested. Below it: no suggestion. */
  minScore?: number;
  limit?: number;
};

/**
 * Placeholder until the bake-off has numbers for the chosen model (ADR-0094); ENG-39 passes the
 * measured value.
 */
export const DEFAULT_CATALOG_MATCH_MIN_SCORE = 0.8;

/**
 * The nearest kits by cosine distance among one model's vectors. The ORDER BY ... LIMIT shape is
 * what lets Postgres walk the HNSW index; the threshold is applied around it.
 */
export function nearestKitsQuery(
  embedder: Pick<CatalogEmbedder, "model" | "modelVersion">,
  vector: number[],
  limit: number,
): SQL {
  const probe = JSON.stringify(vector);
  return sql`SELECT kit_id, 1 - (embedding <=> ${probe}::vector) AS score
    FROM kit_embedding
    WHERE model = ${embedder.model} AND model_version = ${embedder.modelVersion}
    ORDER BY embedding <=> ${probe}::vector
    LIMIT ${limit}`;
}

/**
 * Catalog kits ranked by how close their text is to Vision's read text, best first. Only kits at
 * or above `minScore` come back; an empty list means no suggestion. The catalog function ENG-39
 * calls.
 */
export async function searchCatalogKits(
  db: Db,
  embedder: CatalogEmbedder,
  read: VisionReadText,
  options?: CatalogKitSearchOptions,
): Promise<CatalogKitMatch[]> {
  const text = visionReadMatchText(parseVisionReadText(read));
  const [vector] = await embedTexts(embedder, [text]);
  const minScore = options?.minScore ?? DEFAULT_CATALOG_MATCH_MIN_SCORE;
  const nearest = nearestKitsQuery(embedder, vector!, options?.limit ?? 3);
  const result = await db.execute<{ kit_id: string; score: number }>(
    sql`SELECT kit_id, score FROM (${nearest}) AS nearest WHERE score >= ${minScore} ORDER BY score DESC`,
  );
  return result.rows.map((row) => ({ kitId: row.kit_id, score: Number(row.score) }));
}

import { createHash } from "node:crypto";
import { catalogLabel, type Db, kit, kitEmbedding, season } from "@kit/db";
import type { KitType } from "@kit/domain";
import { and, asc, eq, gt, inArray, ne, or, sql } from "drizzle-orm";

/** A text embedding model behind one small interface, so tests run on a fake (ADR-0094). */
export type CatalogEmbedder = {
  model: string;
  modelVersion: string;
  embed(texts: string[]): Promise<number[][]>;
};

export type EmbedCatalogResult = { embedded: number; skipped: number; removed: number };

/** What one catalog Kit, or one Vision read, says about a shirt; both become text the same way. */
export type CatalogMatchFields = {
  teamNames: readonly string[];
  season?: string;
  kitType?: KitType;
  manufacturerNames: readonly string[];
};

/** The one text layout embedded for a catalog Kit and for Vision's read text alike. */
export function catalogMatchText(fields: CatalogMatchFields): string {
  const parts = [`team: ${fields.teamNames.join(" | ")}`];
  if (fields.season) {
    parts.push(`season: ${fields.season}`);
  }
  if (fields.kitType) {
    parts.push(`type: ${fields.kitType}`);
  }
  if (fields.manufacturerNames.length > 0) {
    parts.push(`manufacturer: ${fields.manufacturerNames.join(" | ")}`);
  }
  return parts.join("; ");
}

/**
 * One vector per text, or nothing is written. The length of each vector is the column's to refuse
 * (vector(768) rejects any other length, and NaN).
 */
export async function embedTexts(embedder: CatalogEmbedder, texts: string[]): Promise<number[][]> {
  const vectors = await embedder.embed(texts);
  if (vectors.length !== texts.length) {
    throw new Error(
      `${embedder.model} returned ${vectors.length} vectors for ${texts.length} texts`,
    );
  }
  return vectors;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Labels first, then aliases, each in text order, without repeats. */
function namesOf(
  labels: ReadonlyArray<{ entityId: string; kind: string; text: string }>,
  entityId: string | null,
): string[] {
  if (!entityId) {
    return [];
  }
  const own = labels.filter((label) => label.entityId === entityId);
  const sorted = [
    ...own.filter((label) => label.kind === "label"),
    ...own.filter((label) => label.kind === "alias"),
  ].map((label) => label.text);
  return [...new Set(sorted)];
}

async function kitTexts(db: Db, afterId: string | null, batchSize: number) {
  const kits = await db
    .select({
      id: kit.id,
      type: kit.type,
      season: season.label,
      teamId: sql<string | null>`coalesce(${kit.clubId}, ${kit.nationalTeamId})`,
      manufacturerId: kit.manufacturerId,
    })
    .from(kit)
    .innerJoin(season, eq(season.id, kit.seasonId))
    .where(afterId ? gt(kit.id, afterId) : undefined)
    .orderBy(asc(kit.id))
    .limit(batchSize);
  const entityIds = [
    ...new Set(kits.flatMap((row) => [row.teamId, row.manufacturerId]).filter((id) => id !== null)),
  ];
  const labels =
    entityIds.length === 0
      ? []
      : await db
          .select({
            entityId: catalogLabel.entityId,
            kind: catalogLabel.kind,
            text: catalogLabel.text,
          })
          .from(catalogLabel)
          .where(
            and(
              inArray(catalogLabel.entityId, entityIds),
              inArray(catalogLabel.entityType, ["club", "national_team", "manufacturer"]),
            ),
          )
          .orderBy(asc(catalogLabel.text));
  return kits.map((row) => {
    const text = catalogMatchText({
      teamNames: namesOf(labels, row.teamId),
      season: row.season,
      kitType: row.type,
      manufacturerNames: namesOf(labels, row.manufacturerId),
    });
    return { kitId: row.id, text, hash: sha256(text) };
  });
}

/**
 * Embeds every catalog Kit's text with one model, in batches. Each batch is written on its own, so
 * a run that stops keeps what it finished; a Kit whose text hash already has a row for this model
 * and version is skipped. After a full run, rows of every other model or version are removed.
 */
export async function embedCatalog(
  db: Db,
  embedder: CatalogEmbedder,
  options?: { batchSize?: number },
): Promise<EmbedCatalogResult> {
  const batchSize = options?.batchSize ?? 100;
  const result: EmbedCatalogResult = { embedded: 0, skipped: 0, removed: 0 };
  let afterId: string | null = null;
  for (;;) {
    const batch = await kitTexts(db, afterId, batchSize);
    if (batch.length === 0) {
      break;
    }
    afterId = batch[batch.length - 1]!.kitId;
    const existing = await db
      .select({ kitId: kitEmbedding.kitId, hash: kitEmbedding.sourceTextHash })
      .from(kitEmbedding)
      .where(
        and(
          eq(kitEmbedding.model, embedder.model),
          eq(kitEmbedding.modelVersion, embedder.modelVersion),
          inArray(
            kitEmbedding.kitId,
            batch.map((row) => row.kitId),
          ),
        ),
      );
    const current = new Set(existing.map((row) => `${row.kitId}:${row.hash}`));
    const todo = batch.filter((row) => !current.has(`${row.kitId}:${row.hash}`));
    result.skipped += batch.length - todo.length;
    if (todo.length === 0) {
      continue;
    }
    const vectors = await embedTexts(
      embedder,
      todo.map((row) => row.text),
    );
    await db
      .insert(kitEmbedding)
      .values(
        todo.map((row, index) => ({
          kitId: row.kitId,
          model: embedder.model,
          modelVersion: embedder.modelVersion,
          embedding: vectors[index]!,
          sourceTextHash: row.hash,
        })),
      )
      .onConflictDoUpdate({
        target: [kitEmbedding.kitId, kitEmbedding.model, kitEmbedding.modelVersion],
        set: {
          embedding: sql`excluded.embedding`,
          sourceTextHash: sql`excluded.source_text_hash`,
          updatedAt: sql`now()`,
        },
      });
    result.embedded += todo.length;
  }
  const removed = await db
    .delete(kitEmbedding)
    .where(
      or(
        ne(kitEmbedding.model, embedder.model),
        ne(kitEmbedding.modelVersion, embedder.modelVersion),
      ),
    )
    .returning({ id: kitEmbedding.id });
  result.removed = removed.length;
  return result;
}

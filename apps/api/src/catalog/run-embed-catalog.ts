import { createDb, SEED_CREATE_DB_OPTIONS } from "@kit/db";
import { embedCatalog } from "./catalog-embedding.js";
import { CATALOG_EMBEDDING_MODEL_ENV, catalogEmbedderFromEnv } from "./openrouter-embedder.js";

/**
 * `node dist/catalog/run-embed-catalog.js` from apps/api. Embeds every catalog Kit with the model
 * in CATALOG_EMBEDDING_MODEL; safe to stop and run again (ADR-0094).
 */
async function main(): Promise<number> {
  const databaseUrl = process.env.DATABASE_URL;
  const embedder = catalogEmbedderFromEnv();
  if (!databaseUrl || !embedder) {
    console.error(
      `DATABASE_URL, OPENROUTER_VISION_API_KEY and ${CATALOG_EMBEDDING_MODEL_ENV} must be set.`,
    );
    return 2;
  }
  const { db, pool } = createDb(databaseUrl, SEED_CREATE_DB_OPTIONS);
  try {
    const result = await embedCatalog(db, embedder);
    process.stdout.write(
      `${JSON.stringify({ model: embedder.model, modelVersion: embedder.modelVersion, ...result })}\n`,
    );
    return 0;
  } finally {
    await pool.end();
  }
}

process.exitCode = await main();

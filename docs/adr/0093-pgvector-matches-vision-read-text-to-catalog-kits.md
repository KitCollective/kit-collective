# pgvector matches Vision's read text to catalog kits

Postgres gets the pgvector extension. Each catalog Kit's text is embedded, and a lookup finds the Kits whose text is closest to what Vision read from the shirt. Every match the Collector confirms is logged with the vector of Vision's read text, so the lookup can get stronger. Exact and alias matching (ADR-0046) stays and runs first; the vector lookup catches the near misses it cannot: an old club name, a spelling variant, a translation.

## What is embedded

- **Catalog Kit text:** the Club or NationalTeam names (every CatalogLabel, labels then aliases), the Season label, the Kit type and the manufacturer names. One text per Kit, in one fixed layout (`catalogMatchText`). This is catalog data, not personal data.
- **Vision's read text:** only the structured read fields `clubHint`, `clubHintAlts`, `seasonHint`, `kitType` and `manufacturerHint`, each a short name, in the same layout. `parseVisionReadText` refuses every other field and any value that looks like bytes, an image, an e-mail address or a phone number.

## What is never embedded

Photos, photo bytes or any image; third-party kit images; collectors' own photos (they wait for ENG-48 and consent); the raw model output (`vision_raw`); printed names and numbers (`playerHint`, `playerNumberHint`); free text a user typed.

## Storage, retention and deletion

- `kit_embedding`: one row per Kit, model and model version, with the SHA-256 of the embedded text and an HNSW index on cosine distance. Catalog data. A changed Kit text is embedded again on the next run. When the model or model version changes, every Kit is embedded with the new one and the rows of the old one are removed at the end of a full run.
- `vision_match_log`: the Vision job, the confirmed catalog Kit, the vector of Vision's read text, the model and the time. The read text itself is not stored. The row belongs to the Collector: it is deleted with the account (the existing account-closing path deletes the Vision jobs, and the row cascades from both the job and the user), and with the Vision job when a UserJersey is deleted. Embeddings are never shown to other Collectors or exported.
- The vector length is fixed at 768. A model that cannot return 768 dimensions needs a migration.

## Model and provider

- The same route as Vision (ADR-0044): OpenRouter with the Nest-only key `OPENROUTER_VISION_API_KEY`, provider `only: google-ai-studio, google-vertex`, `allow_fallbacks: false`, `data_collection: deny`, `sort: latency`. The factory key is never used.
- The model is chosen from a bake-off on our own kits: top-1 and top-3 hit rate on near-miss reads, the listed price and whether the provider keeps or trains on inputs. The candidates are the embedding models OpenRouter serves on that route (`google/gemini-embedding-001`, `google/gemini-embedding-2`, `google/gemini-embedding-2-preview`, OpenRouter's model list on 2026-12-12). **The model is chosen after Nicklas runs the bake-off** (`node dist/catalog/run-embedding-bake-off.js` in `apps/api`); the numbers go in the ticket Log. Until then `CATALOG_EMBEDDING_MODEL` is unset and catalog matching is off. Each row records the model and model version.
- The score threshold below which nothing is suggested is set from the same bake-off.

## Rollout

The migration needs the extension on the server. Staging and production get it in a separate, gated step that is not part of the change that adds the code: check the Postgres image and version on both lanes, take a backup, test a restore into a scratch database with the extension, change the image on staging, verify, and only then production, which Nicklas runs himself. The development lane cannot be promoted to staging before that step, because the migration would fail there.

Status: proposed (ENG-47). Waits for Nicklas's approval.
Supersedes: the "never CLIP/pgvector on the collector path" clause of ADR-0046, for text embeddings only. Image embeddings (CLIP or any other) stay out. ADR-0046's other rules hold: no auto-write of stamdata, no second Gemini call per Save, no fine-tune.

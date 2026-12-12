import { CATALOG_EMBEDDING_DIMENSIONS } from "@kit/db";
import { OPENROUTER_VISION_PROVIDERS } from "../vision/openrouter-vision.js";
import type { CatalogEmbedder } from "./catalog-embedding.js";

export const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";

/**
 * Name of the env var that holds the chosen embedding model (ADR-0093). Unset until Nicklas has
 * picked one from the bake-off; without it catalog matching is off.
 */
export const CATALOG_EMBEDDING_MODEL_ENV = "CATALOG_EMBEDDING_MODEL";

/** The same Google pin as Vision (ADR-0044): no fallback, no provider that keeps inputs. */
export function buildOpenRouterEmbeddingBody(model: string, texts: string[]) {
  return {
    model,
    input: texts,
    dimensions: CATALOG_EMBEDDING_DIMENSIONS,
    encoding_format: "float" as const,
    provider: {
      only: [...OPENROUTER_VISION_PROVIDERS],
      allow_fallbacks: false as const,
      data_collection: "deny" as const,
      sort: "latency" as const,
    },
  };
}

type EmbeddingsResponse = { data?: Array<{ index: number; embedding: number[] }> };

export function createOpenRouterEmbedder(options: {
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
}): CatalogEmbedder {
  const send = options.fetch ?? fetch;
  return {
    model: options.model,
    // The model id carries no version; what we ask of it (the vector length) is the version.
    modelVersion: `dims-${CATALOG_EMBEDDING_DIMENSIONS}`,
    async embed(texts) {
      const response = await send(OPENROUTER_EMBEDDINGS_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(buildOpenRouterEmbeddingBody(options.model, texts)),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 200);
        throw new Error(
          `OpenRouter embeddings for ${options.model} failed: ${response.status} ${detail}`,
        );
      }
      const body = (await response.json()) as EmbeddingsResponse;
      const data = [...(body.data ?? [])].sort((a, b) => a.index - b.index);
      return data.map((item) => item.embedding);
    },
  };
}

/** Uses the Nest Vision key, never the factory key; null when the key or the model is unset. */
export function catalogEmbedderFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): CatalogEmbedder | null {
  const apiKey = env.OPENROUTER_VISION_API_KEY?.trim();
  const model = env[CATALOG_EMBEDDING_MODEL_ENV]?.trim();
  if (!apiKey || !model) {
    return null;
  }
  return createOpenRouterEmbedder({ apiKey, model });
}

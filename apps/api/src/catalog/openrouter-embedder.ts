import { CATALOG_EMBEDDING_DIMENSIONS } from "@kit/db";
import { OPENROUTER_VISION_PROVIDERS } from "../vision/openrouter-vision.js";
import type { CatalogEmbedder } from "./catalog-embedding.js";

export const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";

/**
 * Name of the env var that holds the chosen embedding model (ADR-0094). Unset until Nicklas has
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

export type EmbeddingsFetch = (url: string, init: RequestInit) => Promise<Response>;

function isVector(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number");
}

/** The vectors of an OpenRouter embeddings answer, in input order; anything else throws. */
function parseEmbeddings(body: unknown): number[][] {
  const data = typeof body === "object" && body !== null && "data" in body ? body.data : null;
  if (!Array.isArray(data)) {
    throw new Error("OpenRouter embeddings answer has no data list");
  }
  const items = data.map((item: unknown) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !("index" in item) ||
      typeof item.index !== "number" ||
      !("embedding" in item) ||
      !isVector(item.embedding)
    ) {
      throw new Error("OpenRouter embeddings answer has an item without index and vector");
    }
    return { index: item.index, embedding: item.embedding };
  });
  const ordered = items.sort((a, b) => a.index - b.index);
  if (!ordered.every((item, position) => item.index === position)) {
    throw new Error("OpenRouter embeddings answer has indices that are not 0 to n-1 once each");
  }
  return ordered.map((item) => item.embedding);
}

export function createOpenRouterEmbedder(options: {
  apiKey: string;
  model: string;
  fetch?: EmbeddingsFetch;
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
      return parseEmbeddings(await response.json());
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

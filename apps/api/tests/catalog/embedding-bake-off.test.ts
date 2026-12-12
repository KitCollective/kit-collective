import { CATALOG_EMBEDDING_DIMENSIONS } from "@kit/db";
import { describe, expect, it } from "vitest";
import type { CatalogEmbedder } from "../../src/catalog/catalog-embedding.js";
import {
  BAKE_OFF_CANDIDATES,
  BAKE_OFF_KITS,
  BAKE_OFF_QUERIES,
  type BakeOffKit,
  type BakeOffQuery,
  formatBakeOffReport,
  runBakeOff,
} from "../../src/catalog/embedding-bake-off.js";
import {
  buildOpenRouterEmbeddingBody,
  catalogEmbedderFromEnv,
  createOpenRouterEmbedder,
  type EmbeddingsFetch,
  OPENROUTER_EMBEDDINGS_URL,
} from "../../src/catalog/openrouter-embedder.js";
import { parseVisionReadText } from "../../src/catalog/vision-read-text.js";

function axis(index: number, lean = 0): number[] {
  const vector = new Array<number>(CATALOG_EMBEDDING_DIMENSIONS).fill(0);
  vector[index] = 1;
  vector[index + 1] = lean;
  return vector;
}

/** Each text is placed by hand, so the expected ranking is known without any model. */
function placedEmbedder(places: Record<string, number[]>): CatalogEmbedder {
  return {
    model: "test/placed",
    modelVersion: "v1",
    embed: async (texts) =>
      texts.map((text) => {
        const place = Object.entries(places).find(([needle]) => text.includes(needle));
        if (!place) {
          throw new Error(`no place for ${text}`);
        }
        return place[1];
      }),
  };
}

describe("The embedding bake-off", () => {
  const kits: BakeOffKit[] = [
    { key: "a", teamNames: ["Alpha"], manufacturerNames: [] },
    { key: "b", teamNames: ["Bravo"], manufacturerNames: [] },
    { key: "c", teamNames: ["Charlie"], manufacturerNames: [] },
    { key: "d", teamNames: ["Delta"], manufacturerNames: [] },
  ];
  const queries: BakeOffQuery[] = [
    { read: { clubHint: "Alfa" }, expected: "a", nearMiss: "spelling" },
    { read: { clubHint: "Brav" }, expected: "b", nearMiss: "spelling" },
    { read: { clubHint: "Delt" }, expected: "d", nearMiss: "spelling" },
  ];
  const embedder = placedEmbedder({
    Alpha: axis(0),
    Bravo: axis(10),
    Charlie: axis(20),
    Delta: axis(30),
    Alfa: axis(0, 0.1), // nearest a: a top-1 hit
    Brav: [...axis(20, 0.1)].map((value, index) => (index === 10 ? 0.9 : value)), // c, then b
    Delt: [...axis(0)].map((value, index) => (index === 10 || index === 20 ? 1 : value)), // a, b, c: d misses
  });

  it("counts top-1 and top-3 hits against the expected kits", async () => {
    const result = await runBakeOff(embedder, kits, queries);

    expect(result).toMatchObject({ model: "test/placed", queries: 3, top1: 1, top3: 2 });
    expect(result.misses).toEqual(["Delt -> d (spelling)"]);
    expect(result.queryLatencyMsMedian).toBeGreaterThanOrEqual(0);
  });

  it("prints hit rates, the listed price and the provider's data use per model", async () => {
    const result = await runBakeOff(embedder, kits, queries);
    const report = formatBakeOffReport([
      { result, candidate: { ...BAKE_OFF_CANDIDATES[0]!, model: "test/placed" } },
    ]);

    expect(report).toContain("| test/placed | 1/3 (33%) | 2/3 (67%) |");
    expect(report).toContain(String(BAKE_OFF_CANDIDATES[0]!.pricePerMillionTokensUsd));
    expect(report).toContain(BAKE_OFF_CANDIDATES[0]!.dataUse);
  });

  it("has a fixture of our own kits where every query is allowed read text and names a kit", () => {
    const keys = new Set(BAKE_OFF_KITS.map((kit) => kit.key));
    expect(keys.size).toBe(BAKE_OFF_KITS.length);
    expect(BAKE_OFF_QUERIES.length).toBeGreaterThanOrEqual(10);
    for (const query of BAKE_OFF_QUERIES) {
      expect(keys).toContain(query.expected);
      expect(parseVisionReadText(query.read)).toEqual(query.read);
    }
    expect(new Set(BAKE_OFF_QUERIES.map((query) => query.nearMiss))).toEqual(
      new Set(["old club name", "spelling", "translation", "alias", "exact"]),
    );
  });

  it("lists only Google embedding models, each with a price and a cited source", () => {
    expect(BAKE_OFF_CANDIDATES.length).toBeGreaterThanOrEqual(2);
    for (const candidate of BAKE_OFF_CANDIDATES) {
      expect(candidate.model).toMatch(/^google\//);
      expect(candidate.pricePerMillionTokensUsd).toBeGreaterThan(0);
      expect(candidate.priceSource).toMatch(/^https:\/\/openrouter\.ai\//);
      expect(candidate.dataUseSource).toMatch(/^https:\/\//);
    }
  });
});

describe("The OpenRouter embedder", () => {
  it("asks for the vector length we store on the Google-pinned route of ADR-0044", () => {
    expect(buildOpenRouterEmbeddingBody("google/gemini-embedding-001", ["a", "b"])).toEqual({
      model: "google/gemini-embedding-001",
      input: ["a", "b"],
      dimensions: CATALOG_EMBEDDING_DIMENSIONS,
      encoding_format: "float",
      provider: {
        only: ["google-ai-studio", "google-vertex"],
        allow_fallbacks: false,
        data_collection: "deny",
        sort: "latency",
      },
    });
  });

  it("posts with the key and returns the vectors in input order", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fakeFetch: EmbeddingsFetch = async (url, init) => {
      seen.push({ url, init });
      return new Response(
        JSON.stringify({
          data: [
            { index: 1, embedding: axis(1) },
            { index: 0, embedding: axis(0) },
          ],
        }),
        { status: 200 },
      );
    };
    const embedder = createOpenRouterEmbedder({
      apiKey: "test-key",
      model: "google/gemini-embedding-001",
      fetch: fakeFetch,
    });

    const vectors = await embedder.embed(["first", "second"]);

    expect(vectors[0]![0]).toBe(1);
    expect(vectors[1]![1]).toBe(1);
    expect(seen[0]!.url).toBe(OPENROUTER_EMBEDDINGS_URL);
    expect(new Headers(seen[0]!.init.headers).get("authorization")).toBe("Bearer test-key");
    expect(JSON.parse(String(seen[0]!.init.body)).provider.data_collection).toBe("deny");
    expect(embedder.model).toBe("google/gemini-embedding-001");
    expect(embedder.modelVersion).toBe(`dims-${CATALOG_EMBEDDING_DIMENSIONS}`);
  });

  it("refuses an answer whose items are not vectors", async () => {
    const fakeFetch: EmbeddingsFetch = async () =>
      new Response(JSON.stringify({ data: [{ index: 0, embedding: "not a vector" }] }), {
        status: 200,
      });
    const embedder = createOpenRouterEmbedder({ apiKey: "k", model: "x/y", fetch: fakeFetch });

    await expect(embedder.embed(["a"])).rejects.toThrow(/without index and vector/);
  });

  it.each([
    ["repeats an index", [0, 0]],
    ["skips an index", [0, 2]],
    ["starts above zero", [1, 2]],
  ])("refuses an answer that %s, so no text gets another text's vector", async (_name, indices) => {
    const fakeFetch: EmbeddingsFetch = async () =>
      new Response(
        JSON.stringify({ data: indices.map((index) => ({ index, embedding: axis(index) })) }),
        { status: 200 },
      );
    const embedder = createOpenRouterEmbedder({ apiKey: "k", model: "x/y", fetch: fakeFetch });

    await expect(embedder.embed(["a", "b"])).rejects.toThrow(/indices/);
  });

  it("fails on a provider error without echoing the key", async () => {
    const fakeFetch: EmbeddingsFetch = async () =>
      new Response("no endpoints found", { status: 404 });
    const embedder = createOpenRouterEmbedder({
      apiKey: "secret-key",
      model: "x/y",
      fetch: fakeFetch,
    });

    const failure = await embedder.embed(["a"]).catch((error: Error) => error.message);

    expect(failure).toMatch(/404/);
    expect(failure).not.toContain("secret-key");
  });

  it("is off without the Vision key or without a chosen model", () => {
    expect(catalogEmbedderFromEnv({})).toBeNull();
    expect(catalogEmbedderFromEnv({ OPENROUTER_VISION_API_KEY: "k" })).toBeNull();
    expect(
      catalogEmbedderFromEnv({ CATALOG_EMBEDDING_MODEL: "google/gemini-embedding-001" }),
    ).toBeNull();
    expect(
      catalogEmbedderFromEnv({
        OPENROUTER_VISION_API_KEY: "k",
        CATALOG_EMBEDDING_MODEL: "google/gemini-embedding-001",
      })?.model,
    ).toBe("google/gemini-embedding-001");
  });
});

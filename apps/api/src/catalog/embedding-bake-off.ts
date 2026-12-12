import {
  type CatalogEmbedder,
  type CatalogMatchFields,
  catalogMatchText,
  embedTexts,
} from "./catalog-embedding.js";
import { type VisionReadText, visionReadMatchText } from "./vision-read-text.js";

export type BakeOffKit = CatalogMatchFields & { key: string };
export type BakeOffQuery = { read: VisionReadText; expected: string; nearMiss: string };
export type BakeOffResult = {
  model: string;
  queries: number;
  top1: number;
  top3: number;
  misses: string[];
  /** One read text per call, as a lookup at confirm time sends it. */
  queryLatencyMsMedian: number;
};

export type BakeOffCandidate = {
  model: string;
  pricePerMillionTokensUsd: number;
  priceSource: string;
  dataUse: string;
  dataUseSource: string;
};

const GOOGLE_DATA_USE =
  "Paid Gemini API: prompts not used to improve products, logged for a limited time for abuse checks (period not stated). Vertex AI: no training without permission; may log for abuse.";
const GOOGLE_DATA_USE_SOURCE =
  "https://aistudio.google.com/docs/terms (effective 2026-03-23); https://docs.cloud.google.com/vertex-ai/generative-ai/docs/data-governance (read 2026-12-12)";

/**
 * The text embedding models OpenRouter serves on the Google-pinned route (ADR-0044), from its
 * public model list on 2026-12-12. Prices are OpenRouter's listed input price per 1M tokens.
 */
export const BAKE_OFF_CANDIDATES: readonly BakeOffCandidate[] = [
  {
    model: "google/gemini-embedding-001",
    pricePerMillionTokensUsd: 0.15,
    priceSource:
      "https://openrouter.ai/api/v1/models/google/gemini-embedding-001/endpoints (read 2026-12-12)",
    dataUse: GOOGLE_DATA_USE,
    dataUseSource: GOOGLE_DATA_USE_SOURCE,
  },
  {
    model: "google/gemini-embedding-2",
    pricePerMillionTokensUsd: 0.2,
    priceSource:
      "https://openrouter.ai/api/v1/models/google/gemini-embedding-2/endpoints (read 2026-12-12)",
    dataUse: GOOGLE_DATA_USE,
    dataUseSource: GOOGLE_DATA_USE_SOURCE,
  },
  {
    model: "google/gemini-embedding-2-preview",
    pricePerMillionTokensUsd: 0.2,
    priceSource:
      "https://openrouter.ai/api/v1/models/google/gemini-embedding-2-preview/endpoints (read 2026-12-12; Google AI Studio only)",
    dataUse: GOOGLE_DATA_USE,
    dataUseSource: GOOGLE_DATA_USE_SOURCE,
  },
];

const FCK = ["F.C. København", "F.C. Copenhagen", "FCK", "København"];
const BIF = ["Brøndby IF", "Brondby IF", "BIF", "Brøndby"];
const MUN = ["Manchester United", "Man Utd", "United"];
const BAR = ["FC Barcelona", "Barca", "Barcelona"];

/**
 * Our own kits: the clubs, CatalogLabel names and aliases of the dev catalog
 * (packages/db/src/seed/dev-catalog.ts) and a few clubs with an old or translated name. The
 * manufacturers are fixture values, not catalog facts. No image, only text.
 */
export const BAKE_OFF_KITS: readonly BakeOffKit[] = [
  {
    key: "fck-home-2425",
    teamNames: FCK,
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "fck-away-2425",
    teamNames: FCK,
    season: "2024/25",
    kitType: "away",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "fck-home-2324",
    teamNames: FCK,
    season: "2023/24",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "bif-home-2425",
    teamNames: BIF,
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Hummel"],
  },
  {
    key: "bif-away-2324",
    teamNames: BIF,
    season: "2023/24",
    kitType: "away",
    manufacturerNames: ["Hummel"],
  },
  {
    key: "agf-home-2425",
    teamNames: ["Aarhus GF", "AGF"],
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Hummel"],
  },
  {
    key: "mun-home-2425",
    teamNames: MUN,
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "mun-away-2324",
    teamNames: MUN,
    season: "2023/24",
    kitType: "away",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "bar-home-2425",
    teamNames: BAR,
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Nike"],
  },
  {
    key: "bar-away-2324",
    teamNames: BAR,
    season: "2023/24",
    kitType: "away",
    manufacturerNames: ["Nike"],
  },
  {
    key: "ajax-home-2425",
    teamNames: ["AFC Ajax", "Ajax"],
    season: "2024/25",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "ars-home-2324",
    teamNames: ["Arsenal FC", "Woolwich Arsenal", "The Gunners"],
    season: "2023/24",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "fcb-home-2324",
    teamNames: ["FC Bayern München", "FC Bayern Munich"],
    season: "2023/24",
    kitType: "home",
    manufacturerNames: ["Adidas"],
  },
  {
    key: "den-home-2022",
    teamNames: ["Danmark", "Denmark"],
    season: "2022",
    kitType: "home",
    manufacturerNames: ["Hummel"],
  },
];

/** Handwritten reads of those kits, each a near miss a model has to bridge. */
export const BAKE_OFF_QUERIES: readonly BakeOffQuery[] = [
  {
    nearMiss: "exact",
    expected: "bar-home-2425",
    read: {
      clubHint: "FC Barcelona",
      seasonHint: "2024/25",
      kitType: "home",
      manufacturerHint: "Nike",
    },
  },
  {
    nearMiss: "alias",
    expected: "mun-away-2324",
    read: {
      clubHint: "Man Utd",
      seasonHint: "2023/24",
      kitType: "away",
      manufacturerHint: "Adidas",
    },
  },
  {
    nearMiss: "alias",
    expected: "fck-home-2324",
    read: { clubHint: "FCK", seasonHint: "2023/24", kitType: "home" },
  },
  {
    nearMiss: "old club name",
    expected: "ars-home-2324",
    read: { clubHint: "Woolwich Arsenal", seasonHint: "2023/24", kitType: "home" },
  },
  {
    nearMiss: "old club name",
    expected: "mun-home-2425",
    read: { clubHint: "Newton Heath", seasonHint: "2024/25", kitType: "home" },
  },
  {
    nearMiss: "spelling",
    expected: "bif-home-2425",
    read: {
      clubHint: "Brondby",
      seasonHint: "2024/25",
      kitType: "home",
      manufacturerHint: "Hummel",
    },
  },
  {
    nearMiss: "spelling",
    expected: "bar-away-2324",
    read: {
      clubHint: "Barcelonna",
      seasonHint: "2023/24",
      kitType: "away",
      manufacturerHint: "Nike",
    },
  },
  {
    nearMiss: "spelling",
    expected: "agf-home-2425",
    read: { clubHint: "Aarhus G.F.", seasonHint: "2024/25", kitType: "home" },
  },
  {
    nearMiss: "spelling",
    expected: "ajax-home-2425",
    read: { clubHint: "Ajax Amsterdam", seasonHint: "2024/25", kitType: "home" },
  },
  {
    nearMiss: "translation",
    expected: "fck-away-2425",
    read: { clubHint: "Copenhagen", seasonHint: "2024/25", kitType: "away" },
  },
  {
    nearMiss: "translation",
    expected: "fcb-home-2324",
    read: { clubHint: "Bayern Monaco", seasonHint: "2023/24", kitType: "home" },
  },
  {
    nearMiss: "translation",
    expected: "den-home-2022",
    read: { clubHint: "Dänemark", seasonHint: "2022", kitType: "home", manufacturerHint: "Hummel" },
  },
];

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index]! * b[index]!;
    normA += a[index]! ** 2;
    normB += b[index]! ** 2;
  }
  return dot / (Math.sqrt(normA * normB) || 1);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Embeds the kits once, then each query on its own, and counts where the expected kit ranks. */
export async function runBakeOff(
  embedder: CatalogEmbedder,
  kits: readonly BakeOffKit[] = BAKE_OFF_KITS,
  queries: readonly BakeOffQuery[] = BAKE_OFF_QUERIES,
): Promise<BakeOffResult> {
  const kitVectors = await embedTexts(
    embedder,
    kits.map((kit) => catalogMatchText(kit)),
  );
  const result: BakeOffResult = {
    model: embedder.model,
    queries: queries.length,
    top1: 0,
    top3: 0,
    misses: [],
    queryLatencyMsMedian: 0,
  };
  const latencies: number[] = [];
  for (const query of queries) {
    const started = performance.now();
    const [vector] = await embedTexts(embedder, [visionReadMatchText(query.read)]);
    latencies.push(performance.now() - started);
    const ranked = kits
      .map((kit, index) => ({ key: kit.key, score: cosine(vector!, kitVectors[index]!) }))
      .sort((a, b) => b.score - a.score)
      .map((row) => row.key);
    const rank = ranked.indexOf(query.expected);
    if (rank === 0) {
      result.top1 += 1;
    }
    if (rank >= 0 && rank < 3) {
      result.top3 += 1;
    } else {
      result.misses.push(`${query.read.clubHint} -> ${query.expected} (${query.nearMiss})`);
    }
  }
  result.queryLatencyMsMedian = Math.round(median(latencies));
  return result;
}

function rate(hits: number, total: number): string {
  return `${hits}/${total} (${Math.round((hits / total) * 100)}%)`;
}

/** A Markdown table for the ticket Log: hit rates, latency, listed price and data use. */
export function formatBakeOffReport(
  rows: ReadonlyArray<{ result: BakeOffResult; candidate: BakeOffCandidate }>,
): string {
  const lines = [
    "| Model | Top 1 | Top 3 | Median query latency | USD per 1M input tokens | Keeps or trains on inputs |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const { result, candidate } of rows) {
    lines.push(
      `| ${result.model} | ${rate(result.top1, result.queries)} | ${rate(result.top3, result.queries)} | ${result.queryLatencyMsMedian} ms | ${candidate.pricePerMillionTokensUsd} | ${candidate.dataUse} |`,
    );
  }
  lines.push("", "Sources:");
  for (const { result, candidate } of rows) {
    lines.push(
      `- ${result.model}: price ${candidate.priceSource}; data use ${candidate.dataUseSource}`,
    );
    if (result.misses.length > 0) {
      lines.push(`  - outside the top 3: ${result.misses.join("; ")}`);
    }
  }
  return lines.join("\n");
}

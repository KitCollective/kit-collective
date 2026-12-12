import { createHash } from "node:crypto";
import { CATALOG_EMBEDDING_DIMENSIONS } from "@kit/db";
import type { CatalogEmbedder } from "../../src/catalog/catalog-embedding.js";

/** Folds case and diacritics, so "Brøndby" and "Brondby" share most trigrams. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("ø", "o")
    .replaceAll("æ", "ae")
    .replaceAll("å", "aa")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "");
}

function bucket(trigram: string): number {
  return (
    createHash("sha256").update(trigram).digest().readUInt32BE(0) % CATALOG_EMBEDDING_DIMENSIONS
  );
}

/**
 * A deterministic stand-in for a text embedding model: character trigrams hashed into the vector,
 * then unit length. Similar spellings and shared aliases land close; it knows no language, so a
 * translation only matches when the catalog text carries that name.
 */
export function hashingEmbedder(
  model = "test/hashing",
  modelVersion = "v1",
): CatalogEmbedder & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    model,
    modelVersion,
    calls,
    async embed(texts) {
      calls.push([...texts]);
      return texts.map((text) => {
        const vector = new Array<number>(CATALOG_EMBEDDING_DIMENSIONS).fill(0);
        const padded = `  ${fold(text)}  `;
        for (let index = 0; index + 3 <= padded.length; index += 1) {
          vector[bucket(padded.slice(index, index + 3))]! += 1;
        }
        const length = Math.hypot(...vector) || 1;
        return vector.map((value) => value / length);
      });
    },
  };
}

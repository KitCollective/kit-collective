import type { KitType } from "@kit/domain";

/** The kit's unique identity within an organization season (migration 0043). */
export type KitIdentity = {
  type: KitType;
  /** Goalkeeper kit number (gk-1 = 1). 0 = not numbered. */
  gkSlot: number;
  /** Normalized variant; '' is the standard edition. */
  variantSlug: string;
  /** Edition number within the same type (home-2 = 2). */
  ordinal: number;
};

export const KIT_TYPE_VALUES: readonly KitType[] = [
  "home",
  "away",
  "third",
  "fourth",
  "gk",
  "special",
];

const SMALLINT_MAX = 32767;

export function isKitType(value: unknown): value is KitType {
  return typeof value === "string" && KIT_TYPE_VALUES.some((type) => type === value);
}

/** Turns free text into a slug with only a-z, 0-9 and single hyphens. */
export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replaceAll("ø", "o")
    .replaceAll("æ", "ae")
    .replaceAll("å", "a")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

function smallPositiveInt(token: string | undefined): number | undefined {
  if (!token || !/^\d{1,5}$/.test(token)) {
    return undefined;
  }
  const value = Number(token);
  return value >= 1 && value <= SMALLINT_MAX ? value : undefined;
}

/**
 * Translates type + FKA variant into the unique key.
 * Examples: (gk, "1") → slot 1; (gk, "1-v2") → slot 1 + 'v2'; (home, "2") → ordinal 2;
 * (home, "v2") → variant 'v2'; (away, null) → the standard edition.
 */
export function kitIdentityFrom(type: KitType, variant: string | null | undefined): KitIdentity {
  const tokens = slugify(variant ?? "")
    .split("-")
    .filter((token) => token.length > 0);
  let gkSlot = 0;
  let ordinal = 1;
  const first = smallPositiveInt(tokens[0]);
  if (first !== undefined) {
    if (type === "gk") {
      gkSlot = first;
    } else {
      ordinal = first;
    }
    tokens.shift();
  }
  return { type, gkSlot, variantSlug: tokens.join("-"), ordinal };
}

/** Stable text key for logging and fingerprints. */
export function identityKey(identity: KitIdentity): string {
  return `${identity.type}/${identity.gkSlot}/${identity.variantSlug}/${identity.ordinal}`;
}

/**
 * Normalizes a season text from FKA (slug "2010-11", table "2010/11" or "2010/2011", "2010")
 * to the canonical label ("2010/11" or "2010"). Returns undefined for an unknown format.
 */
export function canonicalSeasonLabel(raw: string | null | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const value = raw.trim();
  const split = value.match(/^((?:18|19|20)\d{2})\s*[-/–]\s*(\d{2}|\d{4})$/);
  if (split?.[1] && split[2]) {
    const start = Number(split[1]);
    const endTwo = split[2].slice(-2);
    const expected = String((start + 1) % 100).padStart(2, "0");
    if (endTwo !== expected) {
      return undefined;
    }
    return `${split[1]}/${endTwo}`;
  }
  const single = value.match(/^((?:18|19|20)\d{2})$/);
  return single?.[1];
}

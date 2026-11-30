import type { KitType } from "@kit/domain";
import { canonicalSeasonLabel } from "./kit-identity.js";

export const FKA_ORIGIN = "https://www.footballkitarchive.com";

export type SourceItemKind = "kit" | "gk_kit" | "training" | "merchandise" | "other";

/** Everything that can be derived from an FKA URL alone (without fetching the page). */
export type FkaUrlFacts = {
  url: string;
  externalId: string;
  slug: string;
  /** Slug without the numeric id, e.g. "aalborg-2010-11-away-kit" — matches the legacy FKA slugs. */
  slugStem: string;
  slugTeam: string | null;
  slugSeasonRaw: string | null;
  seasonLabel: string | null;
  /** What follows the season, e.g. "gk-1-kit" or "training-shirt". */
  slugRemainder: string | null;
  itemKind: SourceItemKind;
  kitType: KitType | null;
  variant: string | null;
  /** Reason, when the URL is not a kit and is therefore marked ignored. */
  ignoreReason: string | null;
};

const TRAINING_WORDS =
  /(?:^|-)(training|traning|pre-match|prematch|warm-up|warmup|pre-season|preseason)(?:-|$)/;
const MERCHANDISE_WORDS =
  /(?:^|-)(jacket|polo|travel|rain|bench|anthem|track|hoodie|sweatshirt|vest|coat|staff|shorts|socks|scarf|jersey-staff|tracksuit|pants|tee|t-shirt|windbreaker|gilet|top)(?:-|$)/;

function closedKitType(value: string | undefined): KitType | null {
  if (
    value === "home" ||
    value === "away" ||
    value === "third" ||
    value === "fourth" ||
    value === "gk" ||
    value === "special"
  ) {
    return value;
  }
  return null;
}

/**
 * Classifies the rest of a kit slug (between the season and "-kit"). Same rules as
 * seed/fkapi (classifyFkaKitRemainder): gk-*, leading home/away/third/fourth/special first, then
 * "<something>-home" → home with a variant, else special.
 */
export function classifyKitRemainder(remainder: string): { type: KitType; variant: string | null } {
  const normalized = remainder
    .trim()
    .toLowerCase()
    .replaceAll(/^-+|-+$/g, "");
  if (normalized === "gk" || normalized.startsWith("gk-")) {
    return { type: "gk", variant: normalized === "gk" ? null : normalized.slice(3) };
  }
  if (normalized === "fifth" || normalized.startsWith("fifth-")) {
    return { type: "special", variant: normalized };
  }
  const startsWithBase = normalized.match(/^(home|away|third|fourth|special)(?:-(.+))?$/);
  const startType = closedKitType(startsWithBase?.[1]);
  if (startType) {
    return { type: startType, variant: startsWithBase?.[2] ?? null };
  }
  // "<competition>-gk" (e.g. champions-league-gk) stays special, as in seed/fkapi and the CSV.
  const endsWithBase = normalized.match(/^(.*)-(home|away|third|fourth)$/);
  const endType = closedKitType(endsWithBase?.[2]);
  if (endsWithBase?.[1] && endType) {
    return { type: endType, variant: endsWithBase[1] };
  }
  return { type: "special", variant: normalized.length > 0 ? normalized : null };
}

/**
 * Finds the season in a slug. Team names can contain years (tsv-1860-munchen), so we prefer
 * the last split year (2010-11); otherwise the last single year, if the rest does not start with a year.
 */
function splitSeason(stem: string): { team: string; season: string; remainder: string } | null {
  // Overlapping years ("-1913-2013-") require that we keep searching from the next character.
  const all: { index: number; season: string }[] = [];
  const re = /-((?:18|19|20)\d{2}(?:-\d{2})?)(?=-)/g;
  let found: RegExpExecArray | null = re.exec(stem);
  while (found) {
    if (found[1]) {
      all.push({ index: found.index, season: found[1] });
    }
    re.lastIndex = found.index + 1;
    found = re.exec(stem);
  }
  if (all.length === 0) {
    return null;
  }
  const splitYears = all.filter((c) => c.season.length === 7);
  const pick = splitYears.length > 0 ? splitYears[splitYears.length - 1] : all[all.length - 1];
  if (!pick || pick.index === 0) {
    return null;
  }
  const team = stem.slice(0, pick.index);
  const remainder = stem.slice(pick.index + pick.season.length + 2);
  if (!team || !remainder) {
    return null;
  }
  return { team, season: pick.season, remainder };
}

/** Reads an FKA detail URL ("/<slug>-<id>/"). Returns null if it has no numeric id. */
export function parseFkaUrl(input: string): FkaUrlFacts | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.hostname !== "www.footballkitarchive.com" && url.hostname !== "footballkitarchive.com") {
    return null;
  }
  const path = url.pathname.toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!path || path.includes("/")) {
    return null;
  }
  const idMatch = path.match(/^([a-z0-9-]+?)-(\d+)$/);
  if (!idMatch?.[1] || !idMatch[2]) {
    return null;
  }
  const slug = path;
  const slugStem = idMatch[1];
  const externalId = String(Number(idMatch[2]));
  const canonicalUrl = `${FKA_ORIGIN}/${slug}/`;
  const split = splitSeason(slugStem);
  const base: Omit<FkaUrlFacts, "itemKind" | "kitType" | "variant" | "ignoreReason"> = {
    url: canonicalUrl,
    externalId,
    slug,
    slugStem,
    slugTeam: split?.team ?? null,
    slugSeasonRaw: split?.season ?? null,
    seasonLabel: canonicalSeasonLabel(split?.season) ?? null,
    slugRemainder: split?.remainder ?? null,
  };
  const remainder = split?.remainder ?? slugStem;

  if (remainder.endsWith("-kit") || remainder === "kit") {
    const kitPart = remainder.replace(/-?kit$/, "");
    if (TRAINING_WORDS.test(kitPart)) {
      return {
        ...base,
        itemKind: "training",
        kitType: null,
        variant: null,
        ignoreReason: "non_kit_training",
      };
    }
    if (MERCHANDISE_WORDS.test(kitPart)) {
      return {
        ...base,
        itemKind: "merchandise",
        kitType: null,
        variant: null,
        ignoreReason: "non_kit_merchandise",
      };
    }
    if (!split) {
      return {
        ...base,
        itemKind: "other",
        kitType: null,
        variant: null,
        ignoreReason: "no_season",
      };
    }
    const classified = classifyKitRemainder(kitPart);
    return {
      ...base,
      itemKind: classified.type === "gk" ? "gk_kit" : "kit",
      kitType: classified.type,
      variant: classified.variant,
      ignoreReason: null,
    };
  }
  if (TRAINING_WORDS.test(remainder)) {
    return {
      ...base,
      itemKind: "training",
      kitType: null,
      variant: null,
      ignoreReason: "non_kit_training",
    };
  }
  if (MERCHANDISE_WORDS.test(remainder) || /(?:^|-)shirt$/.test(remainder)) {
    return {
      ...base,
      itemKind: "merchandise",
      kitType: null,
      variant: null,
      ignoreReason: "non_kit_merchandise",
    };
  }
  return {
    ...base,
    itemKind: "other",
    kitType: null,
    variant: null,
    ignoreReason: "unrecognized_slug",
  };
}

import { KIT_TYPES, type KitType } from "@kit/domain";
import { catalogMatchText } from "./catalog-embedding.js";

/**
 * The only Vision read fields that may be embedded or logged (ADR-0093): what Vision read about
 * the team, season, kit type and manufacturer. Printed names and numbers, the raw model output,
 * photos and anything the Collector typed are not among them.
 */
export const VISION_READ_FIELDS = [
  "clubHint",
  "clubHintAlts",
  "seasonHint",
  "kitType",
  "manufacturerHint",
] as const;

export type VisionReadText = {
  clubHint?: string;
  clubHintAlts?: string[];
  seasonHint?: string;
  kitType?: KitType;
  manufacturerHint?: string;
};

/** Longer than any club, season or manufacturer name in the catalog. */
const MAX_FIELD_LENGTH = 80;
const MAX_ALTS = 3;

/** What a name never holds: bytes, an image, an address or a phone number. */
const REFUSED_TEXT: ReadonlyArray<[RegExp, string]> = [
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses.
  [/[\u0000-\u001f\u007f]/, "control characters"],
  [/data:|base64/i, "an encoded file"],
  [/[A-Za-z0-9+/=]{40,}/, "encoded bytes"],
  [/@/, "an e-mail address"],
  [/(?:\d[\s-]?){6,}/, "a phone number"],
];

/** A season on its own, such as 2024, 2024/25, 2024-25 or 1999-2000: digits, but no phone number. */
const SEASON_SHAPE = /^\d{4}(?:\s*[/-]\s*\d{2}(?:\d{2})?)?$/;

function readName(field: string, value: unknown): string {
  if (typeof value !== "string") {
    throw new Error(`Vision read field ${field} must be text`);
  }
  const text = value.trim();
  if (text.length === 0 || text.length > MAX_FIELD_LENGTH) {
    throw new Error(`Vision read field ${field} must be 1 to ${MAX_FIELD_LENGTH} characters`);
  }
  const isSeason = field === "seasonHint" && SEASON_SHAPE.test(text);
  for (const [pattern, what] of REFUSED_TEXT) {
    if (what === "a phone number" && isSeason) {
      continue;
    }
    if (pattern.test(text)) {
      throw new Error(`Vision read field ${field} looks like ${what}`);
    }
  }
  return text;
}

function readKitType(value: unknown): KitType {
  const kitType = KIT_TYPES.find((type) => type === value);
  if (!kitType) {
    throw new Error("Vision read field kitType must be a catalog kit type");
  }
  return kitType;
}

/**
 * Accepts only the structured Vision read fields, each a short name. Anything else throws, so no
 * photo byte, printed name or free text reaches an embedding or the match log.
 */
export function parseVisionReadText(input: unknown): VisionReadText {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("Vision read text must be an object of read fields");
  }
  const read: VisionReadText = {};
  for (const [field, value] of Object.entries(input)) {
    if (value === undefined || value === null) {
      continue;
    }
    switch (field) {
      case "clubHint":
      case "seasonHint":
      case "manufacturerHint":
        read[field] = readName(field, value);
        break;
      case "clubHintAlts":
        if (!Array.isArray(value) || value.length > MAX_ALTS) {
          throw new Error(`Vision read field clubHintAlts must be at most ${MAX_ALTS} names`);
        }
        read.clubHintAlts = value.map((alt) => readName(field, alt));
        break;
      case "kitType":
        read.kitType = readKitType(value);
        break;
      default:
        throw new Error(`${field} is not an allowed Vision read field`);
    }
  }
  if (Object.keys(read).length === 0) {
    throw new Error("Vision read text has no read field");
  }
  return read;
}

/** Vision's read text in the same layout as a catalog Kit's text. */
export function visionReadMatchText(read: VisionReadText): string {
  return catalogMatchText({
    teamNames: [read.clubHint, ...(read.clubHintAlts ?? [])].filter(
      (name): name is string => name !== undefined,
    ),
    season: read.seasonHint,
    kitType: read.kitType,
    manufacturerNames: read.manufacturerHint ? [read.manufacturerHint] : [],
  });
}

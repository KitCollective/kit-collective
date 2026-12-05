import type { KitType } from "@kit/domain";
import { canonicalSeasonLabel } from "@kit/ingest-core";
import { classifyKitRemainder, parseFkaUrl } from "./fka-url.js";
import { type KitIdentity, kitIdentityFrom, slugify } from "./kit-identity.js";

/**
 * FkaKitParser — reads a Football Kit Archive kit page (raw HTML and/or Firecrawl markdown) into a
 * candidate in the organization model. The parser is a pure function and versioned: when the rules
 * change, PARSER_VERSION is bumped and a reparse job can run the new version over stored raw_page rows.
 */
export const FKA_KIT_PARSER_NAME = "fka-kit";
export const FKA_KIT_PARSER_VERSION = 1;

export type FkaLink = { text: string; href: string | null };
export type FkaFact = { text: string; links: FkaLink[] };

export type FkaCompetitionRef = { name: string; fkaId: string | null; slug: string | null };

export type FkaKitCandidate = {
  parser: string;
  parserVersion: number;
  fkaKitId: string;
  url: string;
  canonicalUrl: string | null;
  teamName: string | null;
  fkaTeamId: string | null;
  fkaTeamSlug: string | null;
  /** Canonical season label ("2010/11") — from the URL, cross-checked against the page's table. */
  seasonLabel: string | null;
  pageSeasonRaw: string | null;
  pageSeasonLabel: string | null;
  identity: KitIdentity | null;
  /** Raw variant from the slug (e.g. "1-v2"). */
  variant: string | null;
  pageTypeLabel: string | null;
  pageType: KitType | null;
  design: string | null;
  colorNames: string | null;
  primaryColorHex: string | null;
  secondaryColorHex: string | null;
  manufacturerName: string | null;
  fkaManufacturerId: string | null;
  sponsorName: string | null;
  competitions: FkaCompetitionRef[];
  releasedOn: string | null;
  description: string | null;
  imageUrl: string | null;
  extraImageUrls: string[];
};

export type ParseOutcome =
  | { ok: true; candidate: FkaKitCandidate }
  | {
      ok: false;
      code: "challenge_page" | "not_a_kit_page" | "empty_page" | "bad_url";
      message: string;
    };

const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

const COLOR_HEX: Record<string, string> = {
  white: "FFFFFF",
  black: "000000",
  red: "FF0000",
  blue: "0000FF",
  "sky blue": "87CEEB",
  "light blue": "ADD8E6",
  navy: "001F5B",
  green: "008000",
  yellow: "FFD700",
  orange: "FF8C00",
  purple: "6A0DAD",
  pink: "FF69B4",
  gold: "C5A572",
  silver: "C0C0C0",
  grey: "808080",
  gray: "808080",
  maroon: "800000",
  burgundy: "800020",
  claret: "7F1734",
  teal: "008080",
};

const CDN_IMAGE =
  /https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^\s"'()<>]+?\.(?:jpg|jpeg|png|webp)/gi;

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function absolute(href: string | null): string | null {
  if (!href) {
    return null;
  }
  if (href.startsWith("//")) {
    return `https:${href}`;
  }
  if (href.startsWith("/")) {
    return `https://www.footballkitarchive.com${href}`;
  }
  return href;
}

/** The fact table from raw HTML: <tr><td>Key</td><td>value</td></tr>. */
function htmlFacts(html: string): Map<string, FkaFact> {
  const facts = new Map<string, FkaFact>();
  const rowRe = /<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
  for (const match of html.matchAll(rowRe)) {
    const key = stripTags(match[1] ?? "").toLowerCase();
    const cell = match[2] ?? "";
    const links: FkaLink[] = [];
    for (const link of cell.matchAll(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      links.push({ text: stripTags(link[2] ?? ""), href: absolute(link[1] ?? null) });
    }
    const text = stripTags(cell);
    if (key && text && !facts.has(key)) {
      facts.set(key, { text, links });
    }
  }
  return facts;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]+/g, "")
    .replace(/\\([|\\-])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The fact table from Firecrawl markdown: "| Key | value |" or "**Key:** value". */
function markdownFacts(markdown: string): Map<string, FkaFact> {
  const facts = new Map<string, FkaFact>();
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    let key: string | undefined;
    let value: string | undefined;
    if (line.startsWith("|")) {
      const cells = line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim());
      if (cells.length < 2 || cells.every((cell) => /^:?-{2,}:?$/.test(cell) || cell === "")) {
        continue;
      }
      key = cells[0];
      value = cells.slice(1).join(" | ");
    } else {
      const bold = line.match(/^\*\*([^*]+?):?\*\*:?\s*(.+)$/);
      if (bold) {
        key = bold[1];
        value = bold[2];
      }
    }
    if (!key || !value) {
      continue;
    }
    const normalizedKey = stripMarkdown(key).toLowerCase().replace(/:$/, "");
    const links: FkaLink[] = [];
    for (const link of value.matchAll(/(?<!!)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      links.push({ text: stripMarkdown(link[1] ?? ""), href: absolute(link[2] ?? null) });
    }
    const text = stripMarkdown(value);
    if (normalizedKey && text && !facts.has(normalizedKey)) {
      facts.set(normalizedKey, { text, links });
    }
  }
  return facts;
}

/** FKA ids in links: team t123, manufacturer b45, competition l254 (last segment). */
function fkaRefFromHref(href: string | null, prefix: "t" | "b" | "l"): string | null {
  if (!href) {
    return null;
  }
  const path = (() => {
    try {
      return new URL(href).pathname;
    } catch {
      return href;
    }
  })().replace(/\/+$/, "");
  const match = path.match(new RegExp(`(?:^|[-/])(${prefix}\\d+)$`));
  return match?.[1] ?? null;
}

function slugFromHref(href: string | null): string | null {
  if (!href) {
    return null;
  }
  try {
    const path = new URL(href).pathname.replace(/^\/+|\/+$/g, "");
    const cleaned = path
      .replace(/-[tbl]\d+$/, "")
      .replace(/-kits$/, "")
      .replace(/\/.*$/, "");
    return cleaned || null;
  } catch {
    return null;
  }
}

function factValue(facts: Map<string, FkaFact>, ...keys: string[]): FkaFact | undefined {
  for (const key of keys) {
    const fact = facts.get(key);
    if (fact) {
      return fact;
    }
  }
  return undefined;
}

function emptyToNull(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-" || trimmed === "–" || /^(none|n\/a|no sponsor)$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function parseFkaReleaseDate(raw: string | null | undefined): string | null {
  const match = raw?.trim().match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  if (!match) {
    return null;
  }
  const month = MONTHS[match[1]?.toLowerCase() ?? ""];
  if (!month || !match[2] || !match[3]) {
    return null;
  }
  return `${match[3]}-${month}-${match[2].padStart(2, "0")}`;
}

export function hexFromColorNames(colorNames: string | null): {
  primary: string | null;
  secondary: string | null;
} {
  if (!colorNames) {
    return { primary: null, secondary: null };
  }
  const hexes = colorNames
    .split("/")
    .map((part) => COLOR_HEX[part.trim().toLowerCase()])
    .filter((hex): hex is string => Boolean(hex));
  return { primary: hexes[0] ?? null, secondary: hexes[1] ?? null };
}

/**
 * The season in the page's table is often short ("10-11"). We use the URL's four-digit season to
 * pick the century; without it we do not guess.
 */
export function pageSeasonLabel(raw: string | null, urlSeasonLabel: string | null): string | null {
  if (!raw) {
    return null;
  }
  const full = canonicalSeasonLabel(raw);
  if (full) {
    return full;
  }
  const short = raw.trim().match(/^(\d{2})\s*[-/]\s*(\d{2})$/);
  if (short?.[1] && short[2] && urlSeasonLabel) {
    const century = urlSeasonLabel.slice(0, 2);
    return canonicalSeasonLabel(`${century}${short[1]}-${short[2]}`) ?? null;
  }
  return null;
}

function isChallengePage(html: string | null, markdown: string | null): boolean {
  const haystack = `${html ?? ""}\n${markdown ?? ""}`.slice(0, 20000);
  return (
    /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(haystack) ||
    /challenge-platform|cf-mitigated|cf_chl_opt/i.test(haystack) ||
    /^#?\s*Just a moment\.\.\./im.test(markdown ?? "")
  );
}

/** FKA's thumbnails are named either …-small/name.jpg or …-small.jpg. */
const SMALL_THUMBNAIL = /-small[./]/i;

function htmlImages(html: string): { primary: string | null; all: string[] } {
  const top =
    html.match(
      /class=["'][^"']*top-image[^"']*["'][^>]*data-src=["'](https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^"']+)["']/i,
    )?.[1] ??
    html.match(
      /data-src=["'](https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^"']+)["'][^>]*class=["'][^"']*top-image/i,
    )?.[1] ??
    html.match(
      /content=["'](https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^"']+)["'][^>]*property=["']og:image["']/i,
    )?.[1] ??
    html.match(
      /property=["']og:image["'][^>]*content=["'](https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^"']+)["']/i,
    )?.[1] ??
    null;
  const start = html.search(/class=["']extra-images-container["']/i);
  const extras: string[] = [];
  if (start >= 0) {
    const rest = html.slice(start);
    const end = rest.search(/class=["'](?:kit-container|players-wearing-kit-heads)["']/i);
    for (const match of (end >= 0 ? rest.slice(0, end) : rest).matchAll(CDN_IMAGE)) {
      extras.push(match[0]);
    }
  }
  return { primary: top, all: extras };
}

function markdownImages(markdown: string): string[] {
  const urls: string[] = [];
  // The kit page itself only: everything from a "Related/Similar/More kits" heading on is other kits.
  const related = markdown.search(/^#{1,6}\s*(?:related|similar|more|other|you may also)\b/im);
  const main = related >= 0 ? markdown.slice(0, related) : markdown;
  // The kit page's own images: the main image (full size) and extra images as
  // [![](…-small/…)](full-size). Thumbnails in "other kits" grids link to kit pages and are
  // left out, because their link does not point at the CDN.
  const own =
    /!\[[^\]]*\]\((https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^)\s]+)\)(?:\]\((https:\/\/(?:cdn\.footballkitarchive\.com|www\.footballkitarchive\.com\/cdn)\/[^)\s]+)\))?/g;
  for (const match of main.matchAll(own)) {
    const image = match[1];
    const linkedFull = match[2];
    if (linkedFull) {
      urls.push(linkedFull);
    } else if (image && !SMALL_THUMBNAIL.test(image)) {
      urls.push(image);
    }
  }
  return urls;
}

function uniqueFullSize(urls: (string | null)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of urls) {
    if (!url || SMALL_THUMBNAIL.test(url) || /\/logos?\//i.test(url) || seen.has(url)) {
      continue;
    }
    seen.add(url);
    out.push(url);
  }
  return out;
}

function htmlDescription(html: string): string | null {
  const block = html.match(/<div class=["']paragraph["']>([\s\S]*?)<\/div>/i)?.[1];
  if (!block) {
    return null;
  }
  const text = stripTags(block);
  return text.length > 0 ? text : null;
}

function htmlCanonical(html: string): string | null {
  return (
    html.match(/rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1] ??
    html.match(/href=["']([^"']+)["']\s+rel=["']canonical["']/i)?.[1] ??
    null
  );
}

function typeFromLabel(label: string | null): KitType | null {
  if (!label) {
    return null;
  }
  const remainder = slugify(label)
    .replace(/-kit$/, "")
    .replace(/^goalkeeper/, "gk");
  return classifyKitRemainder(remainder).type;
}

function competitionsFrom(fact: FkaFact | undefined): FkaCompetitionRef[] {
  if (!fact) {
    return [];
  }
  if (fact.links.length > 0) {
    return fact.links
      .filter((link) => link.text.length > 0)
      .map((link) => ({
        name: link.text,
        fkaId: fkaRefFromHref(link.href, "l"),
        slug: slugFromHref(link.href),
      }));
  }
  return fact.text
    .split(/\s*[,/]\s*/)
    .filter((name) => name.length > 0)
    .map((name) => ({ name, fkaId: null, slug: null }));
}

export function parseFkaKitPage(input: {
  url: string;
  rawHtml?: string | null;
  markdown?: string | null;
}): ParseOutcome {
  const urlFacts = parseFkaUrl(input.url);
  if (!urlFacts) {
    return { ok: false, code: "bad_url", message: `Not an FKA kit URL: ${input.url}` };
  }
  const html = input.rawHtml ?? null;
  const markdown = input.markdown ?? null;
  if (!html?.trim() && !markdown?.trim()) {
    return { ok: false, code: "empty_page", message: "Page has neither HTML nor markdown." };
  }
  if (isChallengePage(html, markdown)) {
    return {
      ok: false,
      code: "challenge_page",
      message: "Page is a Cloudflare challenge, not content.",
    };
  }

  // HTML is the most precise; markdown fills in what HTML lacks.
  const facts = new Map<string, FkaFact>();
  for (const [key, fact] of markdown ? markdownFacts(markdown) : []) {
    facts.set(key, fact);
  }
  for (const [key, fact] of html ? htmlFacts(html) : []) {
    facts.set(key, fact);
  }
  const typeFact = factValue(facts, "type", "kit type");
  const teamFact = factValue(facts, "team", "club", "national team");
  if (!typeFact && !teamFact) {
    return { ok: false, code: "not_a_kit_page", message: "No kit fact table found on page." };
  }

  const teamLink = teamFact?.links[0] ?? null;
  const brandFact = factValue(facts, "brand", "manufacturer");
  const brandLink = brandFact?.links[0] ?? null;
  const seasonFact = factValue(facts, "season");
  const colorNames = emptyToNull(factValue(facts, "colors", "colours")?.text);
  const hex = hexFromColorNames(colorNames);
  const htmlImg = html ? htmlImages(html) : { primary: null, all: [] };
  const mdImg = markdown ? markdownImages(markdown) : [];
  const images = uniqueFullSize([htmlImg.primary, ...mdImg, ...htmlImg.all]);
  const urlSeason = urlFacts.seasonLabel;
  const pageSeasonRaw = seasonFact?.text ?? null;

  const identity =
    urlFacts.kitType !== null ? kitIdentityFrom(urlFacts.kitType, urlFacts.variant) : null;

  return {
    ok: true,
    candidate: {
      parser: FKA_KIT_PARSER_NAME,
      parserVersion: FKA_KIT_PARSER_VERSION,
      fkaKitId: urlFacts.externalId,
      url: urlFacts.url,
      canonicalUrl: html ? htmlCanonical(html) : null,
      teamName: emptyToNull(teamLink?.text ?? teamFact?.text),
      fkaTeamId: fkaRefFromHref(teamLink?.href ?? null, "t"),
      fkaTeamSlug: slugFromHref(teamLink?.href ?? null) ?? urlFacts.slugTeam,
      seasonLabel: urlSeason,
      pageSeasonRaw,
      pageSeasonLabel: pageSeasonLabel(pageSeasonRaw, urlSeason),
      identity,
      variant: urlFacts.variant,
      pageTypeLabel: typeFact?.text ?? null,
      pageType: typeFromLabel(typeFact?.text ?? null),
      design: emptyToNull(factValue(facts, "design", "pattern")?.text),
      colorNames,
      primaryColorHex: hex.primary,
      secondaryColorHex: hex.secondary,
      manufacturerName: emptyToNull(brandLink?.text ?? brandFact?.text),
      fkaManufacturerId: fkaRefFromHref(brandLink?.href ?? null, "b"),
      sponsorName: emptyToNull(factValue(facts, "sponsor", "main sponsor")?.text),
      competitions: competitionsFrom(
        factValue(facts, "league", "leagues", "competition", "competitions"),
      ),
      releasedOn: parseFkaReleaseDate(factValue(facts, "release date", "released")?.text),
      description: html ? htmlDescription(html) : null,
      imageUrl: images[0] ?? null,
      extraImageUrls: images.slice(1),
    },
  };
}

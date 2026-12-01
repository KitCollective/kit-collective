/**
 * The twelve headlines of E-mail 2.0 (docs/design-system.md → Transactional e-mail → The twelve
 * mails). A mail names its headline by key, so a headline is fixed words and can never carry a
 * variable. Each is a pre-rendered image per scheme; `lines` are the drawn line breaks and the
 * image's alt text is the lines joined into one.
 *
 * `width` is the image's width in CSS pixels at the 72 / 64 size. It is measured by
 * `scripts/render-email-assets.mjs`, which refuses to write when a value here is stale.
 */
export const HEADLINES = {
  "login-code": { lines: ["Din kode"], width: 201 },
  "confirm-new-email": { lines: ["Bekræft din", "nye e-mail"], width: 289 },
  "email-changed": { lines: ["Din e-mail", "er ændret"], width: 248 },
  "account-deleted": { lines: ["Din konto", "er slettet"], width: 240 },
  "bid-new": { lines: ["Nyt bud på", "din trøje"], width: 253 },
  "bid-accepted": { lines: ["Dit bud er", "accepteret"], width: 261 },
  "bid-declined": { lines: ["Dit bud er", "afvist"], width: 236 },
  "message-new": { lines: ["Ny besked"], width: 235 },
  "wish-match": { lines: ["Den er", "dukket op"], width: 239 },
  "trial-ending": { lines: ["Prøven slutter", "i morgen"], width: 371 },
  "plus-expired": { lines: ["Plus er", "udløbet"], width: 193 },
  "jersey-taken-down": { lines: ["Din trøje", "er fjernet"], width: 241 },
} as const satisfies Record<string, { lines: readonly string[]; width: number }>;

export type HeadlineKey = keyof typeof HEADLINES;

// SAFETY: `Object.keys` of a literal returns exactly its keys.
const keys = Object.keys(HEADLINES) as HeadlineKey[];
export const HEADLINE_KEYS: readonly HeadlineKey[] = keys;

/** The drawn size on a wide client and at phone width: font size / line height. */
export const HEADLINE_SIZE = { fontSize: 72, lineHeight: 64 } as const;
export const HEADLINE_PHONE_LINE_HEIGHT = 50;

/**
 * Room above the first line box inside the image, in CSS pixels. At 72 / 64 the ring of an Å
 * rises above its line box; the image keeps it, and the renderer takes the same amount off the
 * space above the headline.
 */
export const HEADLINE_BLEED_TOP = 8;

/** The headline in one line, as the image's alt text and in the text body. */
export function headlineText(key: HeadlineKey): string {
  return HEADLINES[key].lines.join(" ");
}

/** Shown size of a headline image in CSS pixels on a wide client. */
export function headlineSize(key: HeadlineKey): { width: number; height: number } {
  const { lines, width } = HEADLINES[key];
  return { width, height: lines.length * HEADLINE_SIZE.lineHeight + HEADLINE_BLEED_TOP };
}

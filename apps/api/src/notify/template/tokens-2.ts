/**
 * Colour, type and spacing for E-mail 2.0 (docs/design-system.md → Transactional e-mail,
 * Revision 2026-12-01). Every value is the lock's; none is invented here. The 1.0 tokens in
 * `tokens.ts` stay as they are until ticket 06 removes them.
 */
export type Scheme2 = {
  ground: string;
  ink: string;
  secondary: string;
  hairline: string;
  rail: string;
  attention: string;
  buttonFill: string;
  buttonLabel: string;
};

export const LIGHT_2: Scheme2 = {
  ground: "#FFFFFF",
  ink: "#1B1C1F",
  secondary: "#62646A",
  hairline: "#E2E2DE",
  // Open (lock → Gaps): drawn #CFCFCB, the Trøjerummet `rail` token is #C9CAC5.
  rail: "#CFCFCB",
  attention: "#EBD96A",
  buttonFill: "#1B1C1F",
  buttonLabel: "#FFFFFF",
};

export const DARK_2: Scheme2 = {
  ground: "#121315",
  ink: "#F2F2EF",
  secondary: "#9A9CA2",
  hairline: "#2B2D31",
  // Open (lock → Gaps): drawn #3A3C41, the Trøjerummet `rail` token is #37393E.
  rail: "#3A3C41",
  attention: "#EBD96A",
  buttonFill: "#F2F2EF",
  buttonLabel: "#121315",
};

const SYSTEM_SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";

/**
 * Live text names the drawn face first and ends in system faces. The numeral stack walks the
 * condensed faces a system ships before the plain ones, narrowest first, so the code and the
 * amounts stay narrow where Saira Extra Condensed is missing: DIN Condensed (Apple), Arial Narrow
 * (Office, macOS), Helvetica Neue Condensed (Apple), Roboto Condensed (Android).
 */
export const FONT_NUMERAL =
  "'Saira Extra Condensed', 'DIN Condensed', 'Arial Narrow', 'HelveticaNeue-CondensedBold', 'Roboto Condensed', sans-serif-condensed, Arial, sans-serif";
export const FONT_DISPLAY = `Archivo, ${SYSTEM_SANS}`;
export const FONT_COPY = `'IBM Plex Sans', ${SYSTEM_SANS}`;

/**
 * This ticket's call: the mail loads Saira Extra Condensed 800, the one face that carries the
 * large numerals, where a client allows `@font-face`. Archivo and IBM Plex Sans are not loaded;
 * their copy falls to the system sans. Set to `false` to load nothing.
 */
export const LOAD_NUMERAL_FACE = true;

/** One size as font size / line height, wide and at phone width. */
type Size = { fontSize: number; lineHeight: number };
type Responsive = { wide: Size; phone: Size };

export const WIDTH_2 = 600;
/** At or below this the phone values apply. */
export const PHONE_BREAKPOINT = 480;
export const SIDE = { wide: 40, phone: 20 } as const;

export const HEAD = {
  wide: { top: 36, bottom: 30 },
  phone: { top: 28, bottom: 24 },
  /** Lockup to headline, and headline to supporting line. */
  gapAfterLockup: 28,
  gapAfterHeadline: 12,
} as const;
export const LOCKUP_HEIGHT = 30;
export const SUPPORTING: Responsive = {
  wide: { fontSize: 18, lineHeight: 26 },
  phone: { fontSize: 17, lineHeight: 24 },
};

export const RAIL_HEIGHT = 3;
export const PHOTO = { wide: { width: 600, height: 420 }, phone: { width: 375, height: 330 } };
/** Not drawn at 375 (lock → Drawn and not drawn): the grey photo keeps its height there. */
export const GREY_PHOTO = { width: 600, height: 340 };

/**
 * The code and the price. Open (lock → Gaps, spec Open 9): these are the sizes in Saira Extra
 * Condensed; the size to use when that face is missing is Nicklas's decision.
 */
export const LARGE_NUMERAL: Responsive = {
  wide: { fontSize: 150, lineHeight: 140 },
  phone: { fontSize: 112, lineHeight: 104 },
};
export const CODE = {
  tracking: "0.02em",
  /** The gap between the two groups of three: the width of a space in Saira Extra Condensed. */
  groupGap: "0.145em",
  padding: { wide: { top: 28, bottom: 8 }, phone: { top: 22, bottom: 8 } },
} as const;
export const PRICE = { paddingTop: 28, paddingBottom: 4, gap: 14 } as const;
export const LARGE_TEXT = {
  fontSize: 34,
  tracking: "-0.02em",
  paddingBottom: 4,
  /** With a label (03): the masked address. Without (08): the message. */
  labelled: { weight: 800, lineHeight: 40, paddingTop: 28 },
  plain: { weight: 700, lineHeight: 42, paddingTop: 32 },
  label: { fontSize: 16, lineHeight: 22, gap: 6 },
} as const;

export const BODY = {
  wide: { top: 28, bottom: 40 },
  phone: { top: 24, bottom: 32 },
  gap: 28,
} as const;
export const JERSEY_ROW = {
  crest: 48,
  gap: 14,
  name: { wide: { fontSize: 24, lineHeight: 28 }, phone: { fontSize: 20, lineHeight: 24 } },
  detail: { wide: { fontSize: 16, lineHeight: 22 }, phone: { fontSize: 15, lineHeight: 20 } },
  right: { wide: { fontSize: 56, lineHeight: 52 }, phone: { fontSize: 44, lineHeight: 42 } },
  underline: { height: 5, gap: 2 },
} as const;
export const BUTTON = { height: 58, radius: 14, fontSize: 17, weight: 600 } as const;
export const MUTED: Size = { fontSize: 15, lineHeight: 22 };

export const FOOTER = { top: 24, bottom: 36, gap: 6, fontSize: 13, lineHeight: 19 } as const;

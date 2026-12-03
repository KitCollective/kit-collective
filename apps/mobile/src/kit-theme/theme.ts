/**
 * The Trøjerummet theme as plain data (docs/design-system.md, Revision 2026-11-28).
 * No React and no React Native here, so a theme can be built, compared and serialised
 * anywhere. It is the only theme in the app.
 */
import { palette } from "./primitives";

export type Scheme = "light" | "dark";

export type ThemeColor = {
  canvas: string;
  surface: string;
  fillSecondary: string;
  fillTertiary: string;
  borderSubtle: string;
  rail: string;
  contentPrimary: string;
  contentSecondary: string;
  contentDisabled: string;
  contentInverse: string;
  fillPrimary: string;
  attention: string;
  onAttention: string;
  danger: string;
  success: string;
  scrim: string;
};

const colors: Record<Scheme, ThemeColor> = {
  light: {
    canvas: palette.white,
    surface: palette.white,
    fillSecondary: palette.stone50,
    fillTertiary: palette.stone100,
    borderSubtle: palette.stone200,
    rail: palette.stone300,
    contentPrimary: palette.ink,
    contentSecondary: palette.grey600,
    contentDisabled: palette.stone400,
    contentInverse: palette.white,
    fillPrimary: palette.ink,
    attention: palette.straw,
    onAttention: palette.ink,
    danger: palette.brick,
    success: palette.grass,
    scrim: palette.inkScrim,
  },
  dark: {
    canvas: palette.night,
    surface: palette.night100,
    fillSecondary: palette.night100,
    fillTertiary: palette.night300,
    borderSubtle: palette.night200,
    rail: palette.night300,
    contentPrimary: palette.chalk,
    contentSecondary: palette.night700,
    contentDisabled: palette.night500,
    contentInverse: palette.night,
    fillPrimary: palette.chalk,
    attention: palette.straw,
    onAttention: palette.ink,
    danger: palette.brickLight,
    success: palette.grassLight,
    scrim: palette.blackScrim,
  },
};

/** Loaded font names. The faces themselves are loaded at the app root. */
const face = {
  print: "SairaExtraCondensed_800ExtraBold",
  printQuiet: "SairaExtraCondensed_600SemiBold",
  nameHeavy: "Archivo_800ExtraBold",
  nameBold: "Archivo_700Bold",
  nameSemi: "Archivo_600SemiBold",
  body: "IBMPlexSans_400Regular",
  bodyStrong: "IBMPlexSans_600SemiBold",
} as const;

export type TypeToken = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  uppercase: boolean;
  /** The lighter face a role takes where it is not the chosen one. */
  quietFontFamily?: string;
};

function role(
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  uppercase = false,
): TypeToken {
  return { fontFamily, fontSize, lineHeight, uppercase };
}

const type = {
  screenTitle: role(face.print, 48, 48, true),
  /** The add flow's wait screens (Gør fotos klar, sorting): a page title that leaves room for the progress. */
  screenTitleSm: role(face.print, 44, 44, true),
  heroTitle: role(face.print, 68, 64, true),
  numberXl: role(face.print, 52, 52),
  season: role(face.print, 44, 44),
  seasonMd: { ...role(face.print, 28, 30), quietFontFamily: face.printQuiet },
  seasonSm: role(face.print, 22, 22),
  title: role(face.nameHeavy, 26, 30),
  heading: role(face.nameBold, 17, 22),
  headingSm: role(face.nameSemi, 14, 18),
  body: role(face.body, 16, 24),
  label: role(face.bodyStrong, 16, 20),
  caption: role(face.body, 13, 19),
};

const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

const size = {
  hitTarget: 44,
  button: 52,
  /** A small pill inside a bar: an AttentionBar's one action. Kept 44 to tap by its target. */
  buttonSmall: 32,
  row: 56,
  rowTall: 72,
  tileAspect: 4 / 5,
  crest: { xs: 16, sm: 20, md: 28, lg: 40, xl: 52 },
  avatar: { sm: 32, md: 48, lg: 64 },
  /** Thickness of the clothes rail, and of the underline under a tab or an amount. */
  rail: 3,
  switch: { width: 52, height: 32, thumb: 28 },
  grabber: { width: 36, height: 5 },
};

const radius = { xs: 4, sm: 8, md: 12, lg: 14, xl: 24, pill: 999 };

type Shadow = {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
  elevation: number;
};

function shadow(y: number, blur: number, opacity: number, androidElevation: number): Shadow {
  return {
    shadowColor: palette.shadow,
    shadowOpacity: opacity,
    shadowRadius: blur,
    shadowOffset: { width: 0, height: y },
    elevation: androidElevation,
  };
}

const elevation = {
  none: shadow(0, 0, 0, 0),
  selected: shadow(1, 3, 0.14, 1),
  overlay: shadow(-8, 28, 0.14, 12),
  float: shadow(8, 24, 0.14, 8),
};

type Bezier = [number, number, number, number];
type Spring = { duration: number; dampingRatio: number };

function motionFor(reduceMotion: boolean) {
  const easing: Record<"out" | "inOut" | "sheet", Bezier> = {
    out: [0.23, 1, 0.32, 1],
    inOut: [0.77, 0, 0.175, 1],
    sheet: [0.32, 0.72, 0, 1],
  };
  const damping = (value: number) => (reduceMotion ? 1 : value);
  const spring: Record<"sheet" | "settle" | "release", Spring> = {
    sheet: { duration: 300, dampingRatio: damping(0.8) },
    settle: { duration: 400, dampingRatio: 1 },
    release: { duration: 400, dampingRatio: damping(0.8) },
  };

  return {
    reduced: reduceMotion,
    easing,
    duration: { press: 120, quick: 180, base: 220, slow: 600 },
    spring,
    pressScale: reduceMotion ? 1 : 0.97,
    /** Sorting: the crest fades in this long after its photo has arrived in the pile. */
    crestAfter: 80,
    /** Bulk add (2026-12-02): a pile's side or season lands on its row. */
    land: 160,
    /** Bulk add (2026-12-02): a ready photo is laid on the deck, tilted up to this far. */
    deck: { duration: 200, tiltDegrees: reduceMotion ? 0 : 8 },
    /** Bulk add (2026-12-02): "Fra bunke til trøjer", the beats of a jersey leaving the deck, in ms. */
    pileToJersey: {
      riffle: 150,
      gather: 380,
      settle: 520,
      straighten: 170,
      flip: 150,
      open: 220,
      hold: 1000,
      fly: 360,
      fastFly: 280,
      fastStagger: 60,
    },
    /** Skeleton loading pulse. Reduced motion holds it still. */
    pulse: { opacity: reduceMotion ? 1 : 0.5, duration: 900 },
    distance: reduceMotion
      ? { rise: 0, drop: 0, swingDegrees: 0, stagger: 0, grow: 1 }
      : { rise: 8, drop: 24, swingDegrees: 3, stagger: 45, grow: 1.15 },
  };
}

export type HapticKind = "selection" | "light" | "medium" | "success" | "error";

const haptic: Record<"step" | "commit" | "landing" | "success" | "error", HapticKind> = {
  step: "selection",
  commit: "light",
  landing: "medium",
  success: "success",
  error: "error",
};

export type HapticToken = keyof typeof haptic;

export type ThemeOptions = { scheme: Scheme; reduceMotion: boolean };

export function buildTheme({ scheme, reduceMotion }: ThemeOptions) {
  // A fresh copy each time: a caller that writes to its theme must not change anyone else's.
  return structuredCloneJson({
    scheme,
    color: colors[scheme],
    type,
    space,
    size,
    radius,
    elevation,
    motion: motionFor(reduceMotion),
    haptic,
  });
}

/** `structuredClone` is not available in every React Native runtime; the theme is plain data. */
function structuredCloneJson<T>(value: T): T {
  // SAFETY: the theme holds only strings, numbers, booleans, arrays and plain objects,
  // so the JSON round trip keeps its type. The round-trip test asserts it.
  return JSON.parse(JSON.stringify(value)) as T;
}

export type Theme = ReturnType<typeof buildTheme>;

/** The Collector's choice wins over the system; unknown values mean light. */
export function resolveScheme(
  chosen: string | null | undefined,
  system: string | null | undefined,
): Scheme {
  const scheme = chosen === "light" || chosen === "dark" ? chosen : system;
  return scheme === "dark" ? "dark" : "light";
}

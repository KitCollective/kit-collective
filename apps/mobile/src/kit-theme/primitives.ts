/**
 * Raw values for the Trøjerummet theme (docs/design-system.md, Revision 2026-11-28).
 * Only `theme.ts` may import this file: everything else reads semantic tokens.
 */
export const palette = {
  white: "#FFFFFF",
  stone50: "#F4F4F2",
  stone100: "#E9E9E5",
  stone200: "#E2E2DE",
  stone300: "#C9CAC5",
  stone400: "#A9AAA6",
  grey600: "#62646A",
  ink: "#1B1C1F",
  night: "#121315",
  night100: "#1C1D20",
  night200: "#2B2D31",
  night300: "#37393E",
  night500: "#5C5E63",
  night700: "#9A9CA2",
  chalk: "#F2F2EF",
  straw: "#EBD96A",
  brick: "#A8362A",
  brickLight: "#E0705F",
  grass: "#2E6B46",
  grassLight: "#6FBF8C",
  inkScrim: "rgba(27,28,31,0.45)",
  blackScrim: "rgba(0,0,0,0.6)",
  shadow: "#1B1C1F",
} as const;

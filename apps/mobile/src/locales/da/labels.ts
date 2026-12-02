import type { JerseySize, KitType, UserJerseyPhotoRole } from "@kit/domain";

const kitType: Record<KitType, string> = {
  home: "Hjemme",
  away: "Ude",
  third: "Tredje",
  fourth: "Fjerde",
  gk: "Keeper",
  special: "Special",
};

const size: Record<JerseySize, string> = {
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
  xxl: "XXL",
};

const photoRole: Record<UserJerseyPhotoRole, string> = {
  front: "Forside",
  back: "Bagside",
  left: "Venstre",
  right: "Højre",
  other: "Andet",
  signature: "Signatur",
  neck_label: "Nakkemærke",
  badge: "Badge",
};

/** Names of the stored values a collector picks or reads: kit type, size, photo role. */
export const labels = { kitType, size, photoRole };

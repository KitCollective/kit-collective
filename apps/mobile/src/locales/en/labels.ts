import type { JerseySize, KitType, UserJerseyPhotoRole } from "@kit/domain";
import type { Copy } from "../index";

const kitType: Record<KitType, string> = {
  home: "Home",
  away: "Away",
  third: "Third",
  fourth: "Fourth",
  gk: "Goalkeeper",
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
  front: "Front",
  back: "Back",
  left: "Left",
  right: "Right",
  other: "Other",
  signature: "Signature",
  neck_label: "Neck label",
  badge: "Badge",
};

export const labels: Copy["labels"] = { kitType, size, photoRole };

import type { Copy } from "../index";
import { api } from "./api";
import { auth } from "./auth";
import { capture } from "./capture";
import { catalog } from "./catalog";
import { collection } from "./collection";
import { firstSession } from "./first-session";
import { inbox } from "./inbox";
import { jerseyDetail } from "./jersey-detail";
import { labels } from "./labels";
import { navigation } from "./navigation";
import { notify } from "./notify";
import { prefs } from "./prefs";
import { premium } from "./premium";
import { profile } from "./profile";
import { profilePrompt } from "./profile-prompt";
import { search } from "./search";
import { settings } from "./settings";
import { shortcuts } from "./shortcuts";
import { ui } from "./ui";
import { wishlist } from "./wishlist";

/** English. Fills every key of the Danish text with the same shape. */
export const en: Copy = {
  api,
  auth,
  capture,
  catalog,
  collection,
  firstSession,
  inbox,
  jerseyDetail,
  labels,
  navigation,
  notify,
  premium,
  prefs,
  profile,
  profilePrompt,
  search,
  settings,
  shortcuts,
  ui,
  wishlist,
};

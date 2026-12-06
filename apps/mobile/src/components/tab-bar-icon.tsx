import type { ImageSourcePropType } from "react-native";
import type { PlaceId } from "@/navigation/place-swipe";

/**
 * Our own tab icons (docs/design-system.md → Tab bar, revision 2026-12-03, rule 2a):
 * filled shapes in Skjoldet's language, the same image in both states. They are
 * black-on-transparent PNGs at `TAB_BAR_ICON_SIZE` (@1x/@2x/@3x), rendered from
 * the vector sources in `.scratch/app-polish/tab-icons/`. Pass one to
 * `NativeTabs.Trigger.Icon` with `renderingMode="template"` so `tintColor` applies.
 * Samling is Skjoldet, drawn slightly smaller so the five read the same size.
 */
export const tabBarIcons: Record<PlaceId, ImageSourcePropType> = {
  search: require("../../assets/brand/kitcollective-tab-search.png"),
  inbox: require("../../assets/brand/kitcollective-tab-inbox.png"),
  collection: require("../../assets/brand/kitcollective-tab-collection.png"),
  wishlist: require("../../assets/brand/kitcollective-tab-wishlist.png"),
  profile: require("../../assets/brand/kitcollective-tab-profile.png"),
};

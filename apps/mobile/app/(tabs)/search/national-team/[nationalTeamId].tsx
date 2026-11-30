import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CatalogDrillScreen } from "@/components/catalog-drill-screen";
import { space } from "@/theme/tokens";

export default function SearchNationalTeamDrillScreen() {
  const insets = useSafeAreaInsets();
  // Below a root place: no Tab bar, only the home indicator to clear.
  const bottomPadding = Math.max(insets.bottom, space.insetMd);

  return <CatalogDrillScreen kind="national_team" contentPaddingBottom={bottomPadding} />;
}

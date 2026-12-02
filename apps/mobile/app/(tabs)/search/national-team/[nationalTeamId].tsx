import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKitTheme } from "@/kit-theme";
import { CatalogDrillScreen } from "@/search/catalog-drill-screen";

export default function SearchNationalTeamDrillScreen() {
  const theme = useKitTheme();
  const insets = useSafeAreaInsets();
  // Below a root place: no Tab bar, only the home indicator to clear.
  const bottomPadding = Math.max(insets.bottom, theme.space.lg);

  return <CatalogDrillScreen kind="national_team" contentPaddingBottom={bottomPadding} />;
}

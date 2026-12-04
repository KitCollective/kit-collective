import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Text } from "@/ui";
import { collectionOfflinePillStyle } from "./collection-offline-pill-style";

/**
 * Samling's offline state: one small pill under the title. What it means is the pill's
 * accessibility hint, not a line on screen (Revision 2026-12-03 · Opstramning, part 4).
 */
export function CollectionOfflinePill() {
  const style = collectionOfflinePillStyle(useKitTheme());

  return (
    <View style={style.row}>
      <View
        testID="collection-offline"
        style={style.pill}
        accessible
        accessibilityRole="text"
        accessibilityLabel={copy.collection.offline.label}
        accessibilityHint={copy.collection.offline.hint}
        accessibilityLiveRegion="polite"
      >
        <View style={style.dot} />
        <Text variant="caption">{copy.collection.offline.label}</Text>
      </View>
    </View>
  );
}

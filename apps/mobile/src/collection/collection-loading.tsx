import { View } from "react-native";
import { collectionGridStyle } from "@/collection/collection-grid-style";
import { CrestSkeletonRow } from "@/collection/crest-skeleton-row";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Skeleton } from "@/ui";

/** The grid's shape while the collection is on its way. */
export function CollectionLoading() {
  const style = collectionGridStyle(useKitTheme());

  return (
    <View accessible accessibilityLabel={copy.collection.loading} testID="collection-loading">
      <CrestSkeletonRow />
      <View style={style.content}>
        {["first", "second"].map((row) => (
          <View key={row} style={style.row}>
            {["left", "right"].map((cell) => (
              <View key={cell} style={style.cell}>
                <Skeleton shape="tile" />
                <View style={style.longLine}>
                  <Skeleton shape="line" />
                </View>
                <View style={style.shortLine}>
                  <Skeleton shape="line" />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

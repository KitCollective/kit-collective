import type { ReactElement } from "react";
import { FlatList, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { JerseyTile, type JerseyTileProps, Skeleton } from "@/ui";
import { gridColumns } from "@/ui/large-text";
import { useLargeText } from "@/ui/use-large-text";
import { profileStyle } from "./profile-style";

export type GridTile = Omit<JerseyTileProps, "onPress"> & { id: string; onPress?: () => void };

/** Two columns of jerseys (one with large text), with whatever belongs above them. */
export function JerseyGrid({
  tiles,
  header,
  bottomInset,
}: {
  tiles: GridTile[];
  header?: ReactElement;
  bottomInset: number;
}) {
  const style = profileStyle(useKitTheme());
  const columns = gridColumns(useLargeText().fontScale);

  return (
    <FlatList
      data={tiles}
      keyExtractor={(tile) => tile.id}
      // A list cannot change its number of columns in place.
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns === 2 ? [style.gridRow, style.grid] : undefined}
      contentContainerStyle={{ gap: style.grid.gap, paddingBottom: bottomInset }}
      ListHeaderComponent={header}
      renderItem={({ item: { id, onPress, ...tile } }) => (
        <View style={columns === 2 ? style.gridCell : style.gridCellFull}>
          <JerseyTile {...tile} onPress={onPress ?? (() => undefined)} />
        </View>
      )}
    />
  );
}

export function JerseyGridLoading() {
  const style = profileStyle(useKitTheme());

  return (
    <View style={style.loadingRow}>
      <View style={style.stripPhoto}>
        <Skeleton shape="tile" />
      </View>
      <View style={style.stripPhoto}>
        <Skeleton shape="tile" />
      </View>
    </View>
  );
}

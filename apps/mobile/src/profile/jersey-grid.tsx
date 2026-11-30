import type { ReactElement } from "react";
import { FlatList, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { JerseyTile, type JerseyTileProps, Skeleton } from "@/ui";
import { profileStyle } from "./profile-style";

export type GridTile = Omit<JerseyTileProps, "onPress"> & { id: string; onPress?: () => void };

/** Two columns of jerseys, with whatever belongs above them. */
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

  return (
    <FlatList
      data={tiles}
      keyExtractor={(tile) => tile.id}
      numColumns={2}
      columnWrapperStyle={[style.gridRow, style.grid]}
      contentContainerStyle={{ gap: style.grid.gap, paddingBottom: bottomInset }}
      ListHeaderComponent={header}
      renderItem={({ item: { id, onPress, ...tile } }) => (
        <View style={style.gridCell}>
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

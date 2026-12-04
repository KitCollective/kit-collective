import { FlatList, View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { collectionGridStyle } from "@/collection/collection-grid-style";
import type { CollectionListRow } from "@/collection/collection-view-model";
import { useKitTheme } from "@/kit-theme";
import { JerseyTile, Text } from "@/ui";
import { TILE_PILL_TONES } from "@/ui/jersey-tile-style";

type CollectionGridProps = {
  rows: CollectionListRow[];
  /** Tiles per row, the same number the rows were cut with. */
  columns: 1 | 2;
  accessToken: string | null;
  /** Room for the native tab bar under the last row. */
  bottomInset: number;
  onOpen: (jerseyId: string) => void;
};

export function CollectionGrid({
  rows,
  columns,
  accessToken,
  bottomInset,
  onOpen,
}: CollectionGridProps) {
  const style = collectionGridStyle(useKitTheme());
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      contentContainerStyle={[style.content, { paddingBottom: bottomInset }]}
      renderItem={({ item: row }) =>
        row.kind === "heading" ? (
          <View
            style={row.filtered ? style.filterHeading : style.heading}
            accessible
            accessibilityRole="header"
          >
            <Text variant={row.filtered ? "title" : "heading"}>{row.label}</Text>
            <Text variant="seasonSm" color="contentSecondary">
              {row.count}
            </Text>
          </View>
        ) : (
          <View style={style.row}>
            {row.tiles.map((tile) => {
              const photo = tile.jersey.photos[0];
              return (
                <JerseyTile
                  key={tile.id}
                  photo={
                    photo ? { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers } : undefined
                  }
                  club={tile.club}
                  crestUri={tile.markUrl ? resolvePhotoUrl(tile.markUrl) : undefined}
                  crestHeaders={headers}
                  season={tile.season}
                  detail={tile.detail}
                  pill={tile.pill}
                  pillTone={tile.status ? TILE_PILL_TONES[tile.status] : undefined}
                  isPrivate={tile.isPrivate}
                  onPress={() => onOpen(tile.id)}
                  testID={`jersey-tile-${tile.id}`}
                />
              );
            })}
            {row.tiles.length === 1 && columns === 2 ? <View style={style.cell} /> : null}
          </View>
        )
      }
    />
  );
}

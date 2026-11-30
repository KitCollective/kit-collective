import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { JerseyTile } from "@/ui";
import { jerseyGridStyle, jerseyPairs } from "./jersey-grid-style";
import { searchTilePhotoSource } from "./search-tile-photo";
import type { SearchTile } from "./search-view-model";

export function JerseyGrid({
  tiles,
  accessToken,
  onOpen,
  testID,
}: {
  tiles: SearchTile[];
  accessToken: string | null | undefined;
  onOpen: (href: string) => void;
  testID?: string;
}) {
  const style = jerseyGridStyle(useKitTheme());
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <View testID={testID} style={style.grid}>
      {jerseyPairs(tiles).map((pair) => (
        <View key={pair[0]?.id} style={style.row}>
          {pair.map((tile) => (
            <JerseyTile
              key={tile.id}
              testID={`jersey-tile-${tile.id}`}
              photo={searchTilePhotoSource(tile.photo, accessToken)}
              club={tile.club}
              crestUri={resolvePhotoUrl(tile.crestPath)}
              crestHeaders={headers}
              season={tile.season}
              detail={tile.detail}
              onPress={() => onOpen(tile.href)}
            />
          ))}
          {pair.length === 1 ? <View style={style.cell} /> : null}
        </View>
      ))}
    </View>
  );
}

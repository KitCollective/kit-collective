import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { JerseyPhoto, Text } from "@/ui";
import type { ExportPreview } from "./export-view-model";
import { exportPaperStyle } from "./profile-style";

/** The top of the list as it will look: a sheet of paper on a quiet table. */
export function ExportPaper({
  handle,
  date,
  preview,
  accessToken,
}: {
  handle: string;
  date: string;
  preview: ExportPreview;
  accessToken: string;
}) {
  const style = exportPaperStyle(useKitTheme());
  const headers = { Authorization: `Bearer ${accessToken}` };

  return (
    <View style={style.table}>
      <View style={style.paper}>
        <View style={style.head}>
          <Text variant="seasonSm" numberOfLines={1}>
            {handle.toUpperCase()}
          </Text>
          <Text variant="caption" color="contentSecondary">
            {date}
          </Text>
        </View>
        {preview.rows.map((row) => (
          <View key={row.id} accessible style={style.row}>
            <View style={style.photo}>
              <JerseyPhoto
                variant="strip"
                source={
                  row.photoPath
                    ? { uri: resolvePhotoUrl(row.photoPath, "grid"), headers }
                    : undefined
                }
              />
            </View>
            <View style={style.main}>
              <Text variant="headingSm" numberOfLines={1}>
                {row.name}
              </Text>
              {row.player ? (
                <Text variant="caption" color="contentSecondary" numberOfLines={1}>
                  {row.player}
                </Text>
              ) : null}
            </View>
            <View style={style.facts}>
              <Text variant="caption" color="contentSecondary">
                {row.size}
              </Text>
              <Text variant="caption" color="contentSecondary">
                {row.condition}
              </Text>
            </View>
          </View>
        ))}
        {preview.more ? (
          <Text variant="caption" color="contentSecondary">
            {preview.more}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

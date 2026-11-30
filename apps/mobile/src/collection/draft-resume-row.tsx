import { useRouter } from "expo-router";
import { Image, View } from "react-native";
import { useParkedRow } from "@/capture/parkedSession";
import {
  draftResumeLabel,
  draftResumeRowStyle,
  draftResumeTarget,
} from "@/collection/draft-resume-row-style";
import { useKitTheme } from "@/kit-theme";
import { Pressable, Text } from "@/ui";

/** What Gør resten færdig senere left behind; gone once the session is finished or discarded. */
export function DraftResumeRow() {
  const router = useRouter();
  const style = draftResumeRowStyle(useKitTheme());
  const row = useParkedRow();

  if (!row) {
    return null;
  }

  return (
    <View style={style.outer}>
      <Pressable
        testID="collection-parked-row"
        accessibilityLabel={draftResumeLabel(row)}
        onPress={() => router.push(draftResumeTarget(row))}
      >
        <View style={style.row}>
          <View style={style.thumbs} accessibilityElementsHidden>
            {row.thumbUris.map((uri, index) => (
              <Image
                key={uri}
                source={{ uri }}
                accessibilityIgnoresInvertColors
                style={[style.thumb, { zIndex: row.thumbUris.length - index }]}
              />
            ))}
          </View>
          <View style={style.copy}>
            <Text variant="headingSm" numberOfLines={1}>
              {row.title}
            </Text>
            <Text variant="caption" color="contentSecondary" numberOfLines={1}>
              {row.caption}
            </Text>
          </View>
          <View style={style.pill}>
            <Text variant="headingSm">{row.pill}</Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

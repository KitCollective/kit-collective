import { type ImageSourcePropType, ScrollView, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { JerseyPhoto } from "@/ui";
import { photoStripStyle } from "./photo-strip-style";

export type PhotoStripProps = {
  photos: readonly { id: string; source: ImageSourcePropType; accessibilityLabel: string }[];
};

/** The back, the details and the signature, below the facts. Nothing when there are none. */
export function PhotoStrip({ photos }: PhotoStripProps) {
  const theme = useKitTheme();
  const { width } = useWindowDimensions();
  const style = photoStripStyle(theme, { screenWidth: width });

  if (photos.length === 0) {
    return null;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={style.content}
      testID="jersey-detail-photo-strip"
    >
      {photos.map((photo, index) => (
        <View
          key={photo.id}
          testID={`jersey-detail-strip-photo-${index + 1}`}
          accessible
          accessibilityRole="image"
          accessibilityLabel={photo.accessibilityLabel}
          style={style.item}
        >
          <JerseyPhoto source={photo.source} variant="strip" />
        </View>
      ))}
    </ScrollView>
  );
}

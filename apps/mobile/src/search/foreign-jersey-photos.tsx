import { useState } from "react";
import { type ImageSourcePropType, ScrollView, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { IconButton, JerseyPhoto, Text } from "@/ui";
import { foreignPhotosStyle } from "./foreign-jersey-style";
import { SEARCH_COPY } from "./search-copy";

type Photo = { id: string; source: ImageSourcePropType; accessibilityLabel: string };

/** The photo across the top, swiped between, with Back, Favorit and More on it and a count. */
export function ForeignJerseyPhotos({
  photos,
  onBack,
  onMore,
  favorite,
}: {
  photos: readonly Photo[];
  onBack: () => void;
  onMore: () => void;
  favorite: { active: boolean; onPress: () => void };
}) {
  const insets = useStableSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const style = foreignPhotosStyle(useKitTheme(), { topInset: insets.top });

  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
      >
        {photos.map((photo) => (
          <View
            key={photo.id}
            accessible
            accessibilityRole="image"
            accessibilityLabel={photo.accessibilityLabel}
            style={{ width }}
          >
            <JerseyPhoto source={photo.source} variant="hero" />
          </View>
        ))}
      </ScrollView>
      <View style={style.chrome} pointerEvents="box-none">
        <IconButton
          variant="onPhoto"
          icon="chevron-back"
          label={SEARCH_COPY.back}
          onPress={onBack}
          testID="jersey-detail-back"
        />
        <View style={style.trailing} pointerEvents="box-none">
          <IconButton
            variant="onPhoto"
            icon={favorite.active ? "heart" : "heart-outline"}
            label={favorite.active ? "Fjern favorit" : "Gem favorit"}
            onPress={favorite.onPress}
            testID="jersey-detail-favorite"
          />
          <IconButton
            variant="onPhoto"
            icon="ellipsis-horizontal"
            label="Mere"
            onPress={onMore}
            testID="jersey-detail-more"
          />
        </View>
      </View>
      <View
        style={style.count}
        accessible
        accessibilityLabel={`Foto ${index + 1} af ${photos.length}`}
        testID="jersey-detail-photo-count"
      >
        <Text variant="caption">{`${index + 1} af ${photos.length}`}</Text>
      </View>
    </View>
  );
}

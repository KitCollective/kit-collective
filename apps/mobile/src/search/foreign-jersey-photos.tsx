import { useState } from "react";
import { type ImageSourcePropType, ScrollView, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { IconButton, JerseyPhoto, Text } from "@/ui";
import { foreignPhotosStyle } from "./foreign-jersey-style";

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
          label={copy.search.back}
          onPress={onBack}
          testID="jersey-detail-back"
        />
        <View style={style.trailing} pointerEvents="box-none">
          <IconButton
            variant="onPhoto"
            icon={favorite.active ? "heart" : "heart-outline"}
            label={
              favorite.active ? copy.search.jersey.removeFavorite : copy.search.jersey.saveFavorite
            }
            onPress={favorite.onPress}
            testID="jersey-detail-favorite"
          />
          <IconButton
            variant="onPhoto"
            icon="ellipsis-horizontal"
            label={copy.search.jersey.more}
            onPress={onMore}
            testID="jersey-detail-more"
          />
        </View>
      </View>
      <View
        style={style.count}
        accessible
        accessibilityLabel={copy.search.jersey.photoCountLabel(index + 1, photos.length)}
        testID="jersey-detail-photo-count"
      >
        <Text variant="caption">{copy.search.jersey.photoCount(index + 1, photos.length)}</Text>
      </View>
    </View>
  );
}

import { type ReactNode, useState } from "react";
import { type ImageSourcePropType, ScrollView, useWindowDimensions, View } from "react-native";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, IconButton, JerseyPhoto } from "@/ui";
import { jerseyPageStyle, showsPinnedHeader } from "./jersey-page-style";

export type JerseyPageProps = {
  /** Shown in the header that stays once the photo has scrolled away. */
  title: string;
  photos: readonly { id: string; source: ImageSourcePropType; accessibilityLabel: string }[];
  backLabel: string;
  moreLabel: string;
  onBack: () => void;
  onMore: () => void;
  children: ReactNode;
};

/** The photo across the top with Back and More on it, then the page below. */
export function JerseyPage({
  title,
  photos,
  backLabel,
  moreLabel,
  onBack,
  onMore,
  children,
}: JerseyPageProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [pinned, setPinned] = useState(false);
  const style = jerseyPageStyle(theme, {
    topInset: insets.top,
    bottomInset: tabBarContentInset(insets.bottom),
  });

  return (
    <>
      <ScrollView
        contentContainerStyle={style.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) =>
          setPinned(
            showsPinnedHeader({
              offset: event.nativeEvent.contentOffset.y,
              screenWidth: width,
              photoAspect: theme.size.tileAspect,
              topInset: insets.top,
            }),
          )
        }
      >
        <View>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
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
              label={backLabel}
              onPress={onBack}
              testID="jersey-detail-back"
            />
            <IconButton
              variant="onPhoto"
              icon="ellipsis-horizontal"
              label={moreLabel}
              onPress={onMore}
              testID="jersey-detail-more"
            />
          </View>
        </View>
        {children}
      </ScrollView>
      {pinned ? (
        <View style={style.pinned}>
          <DrillHeader
            testID="jersey-detail-pinned-header"
            title={title}
            backLabel={backLabel}
            onBack={onBack}
            action={{
              icon: "ellipsis-horizontal",
              label: moreLabel,
              onPress: onMore,
              testID: "jersey-detail-more-pinned",
            }}
          />
        </View>
      ) : null}
    </>
  );
}

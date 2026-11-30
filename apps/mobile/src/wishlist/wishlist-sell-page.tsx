import { ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import type { SellPage } from "@/premium/plus-view-model";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, Crest, Screen, ScreenHeader, Skeleton, StatusPill, Text } from "@/ui";
import { wishlistSellPageStyle } from "./wishlist-sell-page-style";

type WishlistSellPageProps = {
  sell: SellPage;
  /** True while the store has not answered; without it a missing price leaves the line empty. */
  priceLoading: boolean;
  onPressPlus: () => void;
};

/** A picture of the feature, not a real wish: the handles are made up and there are no photos. */
const EXAMPLE = {
  season: "11/12",
  handles: ["frederik_kits", "gooner_dk"],
};

/**
 * Ønsker for a Collector without Plus: it says what the feature does, shows one example Wish and
 * one button. Nothing opens or starts by itself (docs/design-system.md → Ønsker, Without Plus).
 */
export function WishlistSellPage({ sell, priceLoading, onPressPlus }: WishlistSellPageProps) {
  const style = wishlistSellPageStyle(useKitTheme());
  const insets = useStableSafeAreaInsets();

  return (
    <Screen testID="wishlist-sell-page">
      <ScreenHeader title={copy.wishlist.sell.header} />
      <ScrollView style={style.body}>
        <View style={style.pitch}>
          <Text variant="title">{copy.wishlist.sell.title}</Text>
          <Text variant="body" color="contentSecondary">
            {copy.wishlist.sell.body}
          </Text>
        </View>
        <View
          style={style.example}
          accessible
          accessibilityLabel={copy.wishlist.sell.exampleLabel(
            copy.wishlist.sell.exampleTitle,
            copy.wishlist.sell.exampleNew,
          )}
          testID="wishlist-example-row"
        >
          <View style={style.head}>
            <Crest name={copy.wishlist.sell.exampleTitle} size="lg" />
            <View style={style.headText}>
              <Text variant="heading">{copy.wishlist.sell.exampleTitle}</Text>
              <Text variant="caption" color="contentSecondary">
                {copy.wishlist.sell.exampleDetail}
              </Text>
            </View>
            <Text variant="seasonSm">{EXAMPLE.season}</Text>
          </View>
          <View style={style.photos}>
            {EXAMPLE.handles.map((handle, index) => (
              <View key={handle} style={style.photo}>
                <View style={[style.frame, { aspectRatio: style.frameAspect }]}>
                  {index === 0 ? (
                    <View style={style.pill}>
                      <StatusPill label={copy.wishlist.sell.exampleNew} />
                    </View>
                  ) : null}
                </View>
                <Text variant="caption" color="contentSecondary">
                  {handle}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color="contentSecondary">
            {copy.wishlist.sell.exampleCaption}
          </Text>
        </View>
      </ScrollView>
      <View style={[style.dock, { paddingBottom: insets.bottom + style.dock.gap }]}>
        <Button label={sell.buttonLabel} testID="wishlist-plus-cta" onPress={onPressPlus} />
        <View style={style.caption}>
          {sell.caption ? (
            <Text variant="caption" color="contentSecondary">
              {sell.caption}
            </Text>
          ) : priceLoading ? (
            <View style={style.captionSkeleton}>
              <Skeleton shape="line" />
            </View>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

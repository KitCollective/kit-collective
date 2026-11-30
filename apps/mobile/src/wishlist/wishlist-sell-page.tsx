import { ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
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
  title: "Arsenal, hjemme",
  detail: "Størrelse M",
  season: "11/12",
  newLabel: "2 nye",
  handles: ["frederik_kits", "gooner_dk"],
  caption: "Eksempel",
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
      <ScreenHeader title="Ønsker" />
      <ScrollView style={style.body}>
        <View style={style.pitch}>
          <Text variant="title">Få besked, når trøjen dukker op</Text>
          <Text variant="body" color="contentSecondary">
            Vi siger til, når en samler åbner den for bud.
          </Text>
        </View>
        <View
          style={style.example}
          accessible
          accessibilityLabel={`Eksempel på et ønske, ${EXAMPLE.title}, ${EXAMPLE.newLabel}`}
          testID="wishlist-example-row"
        >
          <View style={style.head}>
            <Crest name={EXAMPLE.title} size="lg" />
            <View style={style.headText}>
              <Text variant="heading">{EXAMPLE.title}</Text>
              <Text variant="caption" color="contentSecondary">
                {EXAMPLE.detail}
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
                      <StatusPill label={EXAMPLE.newLabel} />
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
            {EXAMPLE.caption}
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

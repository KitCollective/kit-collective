import { Image, View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useMarks } from "@/catalog/use-mark";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import { Button, Crest, IconButton, JerseyPhoto, Pressable, StatusPill, Text } from "@/ui";
import { foundMomentKey } from "./found-moment";
import { useFoundMoment } from "./use-found-moment";
import { foundMomentStyle, wishMatchStyle } from "./wish-match-style";
import type { FoundWishView, WishMatchPhoto } from "./wishlist-view-model";

type WishMatchProps = {
  wish: FoundWishView;
  /** Only the first found wish carries the screen's one dark action. */
  primary: boolean;
  /** The Ønsker tab is the one on screen. */
  onScreen: boolean;
  photoSource: (
    thumbUrl: string | null,
  ) => { uri: string; headers?: Record<string, string> } | null;
  onOpen: (route: string) => void;
  onBid: () => void;
  onMore: () => void;
};

export function WishMatch({
  wish,
  primary,
  onScreen,
  photoSource,
  onOpen,
  onBid,
  onMore,
}: WishMatchProps) {
  const theme = useKitTheme();
  const style = wishMatchStyle(theme);
  const { phase, onPhotoLoaded } = useFoundMoment(
    foundMomentKey(wish.id, wish.match.jerseyId),
    wish.isNewMatch,
    onScreen,
  );
  const moment = foundMomentStyle(theme, { phase });
  const transition = {
    transitionDuration: moment.duration,
    transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
  };
  const photo = (match: WishMatchPhoto) => photoSource(match.thumbUrl) ?? undefined;
  const source = photo(wish.match);
  const crest = useMarks()(wish.crestPath);

  return (
    <View style={style.container} testID="wishlist-match">
      <Pressable
        accessibilityLabel={wish.match.accessibilityLabel}
        onPress={() => onOpen(wish.match.route)}
      >
        <View style={style.photo}>
          <JerseyPhoto variant="hero" source={source}>
            {phase === "none" ? null : (
              <>
                {/* The same photo, unseen: it says when the moment has something to colour. */}
                <Image
                  source={source ?? {}}
                  style={style.loadProbe}
                  onLoadEnd={onPhotoLoaded}
                  accessible={false}
                />
                <Animated.View
                  style={{ ...moment.grey, ...transition, transitionProperty: "opacity" }}
                />
              </>
            )}
            {wish.newLabel ? (
              <View style={style.pill}>
                <StatusPill label={wish.newLabel} />
              </View>
            ) : null}
          </JerseyPhoto>
        </View>
      </Pressable>
      <View style={style.info}>
        <Crest uri={crest.uri} headers={crest.headers} name={wish.mark} size="lg" />
        <View
          style={style.text}
          accessible
          accessibilityLabel={`${wish.accessibilityLabel}. ${wish.line}`}
        >
          <View style={style.title}>
            <Text variant="heading">{wish.title}</Text>
            {phase === "none" ? null : (
              <Animated.View
                style={{ ...moment.underline, ...transition, transitionProperty: "transform" }}
              />
            )}
          </View>
          <Text variant="caption" color="contentSecondary">
            {wish.line}
          </Text>
        </View>
        {wish.season ? <Text variant="season">{wish.season}</Text> : null}
        <IconButton
          icon="ellipsis-horizontal"
          label={`${copy.wishlist.more.name}, ${wish.title}`}
          testID="wishlist-more"
          onPress={onMore}
        />
      </View>
      <View style={style.action}>
        <Button
          variant={primary ? "primary" : "secondary"}
          label={wish.bidLabel}
          testID="wishlist-bid"
          onPress={onBid}
        />
      </View>
      {wish.others.length > 0 ? (
        // Swipe lock (Tab bar revision 2026-12-03, rule 5): the row keeps the finger until its edge.
        <SwipeLockedScrollView
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={style.others}
        >
          {wish.others.map((other) => (
            <Pressable
              key={other.jerseyId}
              accessibilityLabel={other.accessibilityLabel}
              onPress={() => onOpen(other.route)}
            >
              <View style={style.other}>
                <JerseyPhoto source={photo(other)} />
                <Text variant="caption" color="contentSecondary" numberOfLines={1}>
                  {other.handle}
                </Text>
              </View>
            </Pressable>
          ))}
        </SwipeLockedScrollView>
      ) : null}
    </View>
  );
}

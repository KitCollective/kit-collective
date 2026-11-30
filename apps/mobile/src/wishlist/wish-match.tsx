import { ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Crest, IconButton, JerseyPhoto, Pressable, StatusPill, Text } from "@/ui";
import { wishMatchStyle } from "./wish-match-style";
import type { FoundWishView, WishMatchPhoto } from "./wishlist-view-model";

type WishMatchProps = {
  wish: FoundWishView;
  /** Only the first found wish carries the screen's one dark action. */
  primary: boolean;
  photoSource: (
    thumbUrl: string | null,
  ) => { uri: string; headers?: Record<string, string> } | null;
  onOpen: (route: string) => void;
  onBid: () => void;
  onMore: () => void;
};

export function WishMatch({ wish, primary, photoSource, onOpen, onBid, onMore }: WishMatchProps) {
  const style = wishMatchStyle(useKitTheme());

  const photo = (match: WishMatchPhoto) => photoSource(match.thumbUrl) ?? undefined;

  return (
    <View style={style.container} testID="wishlist-match">
      <Pressable
        accessibilityLabel={wish.match.accessibilityLabel}
        onPress={() => onOpen(wish.match.route)}
      >
        <View style={style.photo}>
          <JerseyPhoto variant="hero" source={photo(wish.match)}>
            {wish.newLabel ? (
              <View style={style.pill}>
                <StatusPill label={wish.newLabel} />
              </View>
            ) : null}
          </JerseyPhoto>
        </View>
      </Pressable>
      <View style={style.info}>
        <Crest name={wish.mark} size="lg" />
        <View
          style={style.text}
          accessible
          accessibilityLabel={`${wish.accessibilityLabel}. ${wish.line}`}
        >
          <Text variant="heading">{wish.title}</Text>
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
        <ScrollView
          horizontal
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
        </ScrollView>
      ) : null}
    </View>
  );
}

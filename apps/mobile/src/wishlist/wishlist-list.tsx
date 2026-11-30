import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Skeleton, Text } from "@/ui";
import { wishlistListStyle } from "./wishlist-list-style";
import type { WishlistLapsedCard } from "./wishlist-view-model";

export function WishlistList({
  bottomInset,
  children,
}: {
  /** Room for the tab bar under the last row. */
  bottomInset: number;
  children: ReactNode;
}) {
  const style = wishlistListStyle(useKitTheme());

  return (
    <ScrollView style={style.list} contentContainerStyle={{ paddingBottom: bottomInset }}>
      {children}
    </ScrollView>
  );
}

export function WishSectionHeading({ title }: { title: string }) {
  const style = wishlistListStyle(useKitTheme());

  return (
    <View style={style.heading}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

/** Says that Plus has expired, first on the list, with the one way back. */
export function WishLapsedNotice({
  card,
  onContinue,
}: {
  card: WishlistLapsedCard;
  onContinue: () => void;
}) {
  const style = wishlistListStyle(useKitTheme());

  return (
    <View testID="wishlist-lapsed-card" style={style.lapsed}>
      <Text variant="title" accessibilityRole="header">
        {card.title}
      </Text>
      <Text variant="body" color="contentSecondary">
        {card.body}
      </Text>
      <View style={style.lapsedAction}>
        <Button label={card.buttonLabel} testID="wishlist-lapsed-continue" onPress={onContinue} />
      </View>
    </View>
  );
}

/** No wishes. A lapsed Collector gets the words alone, since nothing can be added. */
export function WishlistEmptyBody({
  notice,
  title,
  children,
}: {
  notice: ReactNode;
  /** Shown when there is no empty state with an action to carry it. */
  title: string | null;
  children?: ReactNode;
}) {
  const style = wishlistListStyle(useKitTheme());

  return (
    <>
      {notice}
      <View style={style.empty}>
        {title ? (
          <View style={style.emptyTitle}>
            <Text variant="title" accessibilityRole="header">
              {title}
            </Text>
          </View>
        ) : null}
        {children}
      </View>
    </>
  );
}

/** The list's shape while the wishes are on their way. */
export function WishlistLoading() {
  const { loading } = wishlistListStyle(useKitTheme());

  return (
    <View accessible accessibilityLabel={copy.wishlist.loading} testID="wishlist-loading">
      {["first", "second", "third"].map((row) => (
        <View key={row} style={loading.row}>
          <Skeleton shape="crest" />
          <View style={loading.lines}>
            <View style={loading.shortLine}>
              <Skeleton shape="line" />
            </View>
            <View style={loading.longLine}>
              <Skeleton shape="line" />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

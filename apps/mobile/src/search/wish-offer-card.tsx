import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Text } from "@/ui";
import { wishOfferCardStyle } from "./wish-offer-card-style";

/** Ingen åbne for bud, and Ønsk denne (docs/design-system.md → Ønsker). */
export function WishOfferCard({ body, onWish }: { body: string; onWish: () => void }) {
  const style = wishOfferCardStyle(useKitTheme());

  return (
    <View testID="kit-wish-offer" style={style.card}>
      <View style={style.copy}>
        <Text variant="heading" accessibilityRole="header">
          {copy.search.wishOffer.title}
        </Text>
        <Text variant="caption" color="contentSecondary">
          {body}
        </Text>
      </View>
      <Button label={copy.search.wishOffer.action} testID="kit-wish" onPress={onWish} />
    </View>
  );
}

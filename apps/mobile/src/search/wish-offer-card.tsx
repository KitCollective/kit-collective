import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Button, Text } from "@/ui";
import { wishOfferCardStyle } from "./wish-offer-card-style";

/** Ingen åbne for bud, and Ønsk denne (docs/design-system.md → Ønsker). */
export function WishOfferCard({ body, onWish }: { body: string; onWish: () => void }) {
  const style = wishOfferCardStyle(useKitTheme());

  return (
    <View testID="kit-wish-offer" style={style.card}>
      <View style={style.copy}>
        <Text variant="heading" accessibilityRole="header">
          Ingen åbne for bud
        </Text>
        <Text variant="caption" color="contentSecondary">
          {body}
        </Text>
      </View>
      <Button label="Ønsk denne" testID="kit-wish" onPress={onWish} />
    </View>
  );
}

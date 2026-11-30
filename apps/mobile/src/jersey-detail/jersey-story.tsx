import {
  Image,
  type ImageSourcePropType,
  Pressable as NativePressable,
  useWindowDimensions,
  View,
} from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { jerseyPhotoImageStyle } from "@/ui/jersey-photo-style";
import { pressStyle } from "@/ui/pressable-style";
import type { SignatureView, StoryView } from "./jersey-detail-view-model";
import { jerseyStoryStyle, signatureCloseUpStyle } from "./jersey-story-style";

export type JerseyStoryQuoteProps = {
  story: StoryView;
  onPress: () => void;
};

/** The Collector's own words under the header. Tap to change them. */
export function JerseyStoryQuote({ story, onPress }: JerseyStoryQuoteProps) {
  const theme = useKitTheme();
  const style = jerseyStoryStyle(theme);

  return (
    <NativePressable
      testID="jersey-detail-story"
      accessibilityRole="button"
      accessibilityLabel={story.accessibilityLabel}
      accessibilityHint={story.accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [style.quote, pressStyle(theme, { pressed })]}
    >
      <Text variant="heading">{story.text}</Text>
    </NativePressable>
  );
}

export type SignatureCloseUpProps = {
  signature: SignatureView;
  source: ImageSourcePropType;
};

export function SignatureCloseUp({ signature, source }: SignatureCloseUpProps) {
  const theme = useKitTheme();
  const { width } = useWindowDimensions();
  const style = signatureCloseUpStyle(theme, { screenWidth: width });

  return (
    <View testID="jersey-detail-signature">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={signature.accessibilityLabel}
        style={style.frame}
      >
        <Image source={source} resizeMode="cover" style={jerseyPhotoImageStyle} />
      </View>
      <View style={style.caption}>
        <Text variant="caption" color="contentSecondary">
          {signature.caption}
        </Text>
      </View>
    </View>
  );
}

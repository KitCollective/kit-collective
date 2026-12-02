import { Image, Pressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";

type SessionSummaryRowProps = {
  thumbUris: string[];
  title: string;
  caption?: string | null;
  /** The `fill.primary` pill on the trailing edge. The whole row is one press. */
  pillLabel: string;
  onPress: () => void;
  testID: string;
};

/**
 * The overview's inbox row (**4 fotos uden trøje**, **Sortér**): `fill.secondary`, `radius.md`,
 * overlapping 4:5 thumbs, a `heading-sm` title, a `caption` line, a pill.
 */
export function SessionSummaryRow({
  thumbUris,
  title,
  caption,
  pillLabel,
  onPress,
  testID,
}: SessionSummaryRowProps) {
  const theme = useKitTheme();
  const thumbWidth = theme.space.xl + theme.space.sm;
  const thumbHeight = thumbWidth / theme.size.tileAspect;
  const thumbOverlap = theme.space.sm;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={caption ? `${title}. ${caption}. ${pillLabel}` : `${title}. ${pillLabel}`}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: theme.size.hitTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.space.md,
          padding: theme.space.sm,
          borderRadius: theme.radius.md,
          backgroundColor: theme.color.fillSecondary,
        },
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={{ flexDirection: "row" }} accessibilityElementsHidden>
        {thumbUris.map((uri, index) => (
          <Image
            key={uri}
            source={{ uri }}
            accessibilityIgnoresInvertColors
            style={{
              width: thumbWidth,
              height: thumbHeight,
              borderRadius: theme.radius.sm,
              borderWidth: 1,
              backgroundColor: theme.color.borderSubtle,
              borderColor: theme.color.fillSecondary,
              marginLeft: index === 0 ? 0 : -thumbOverlap,
            }}
          />
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} variant="headingSm">
          {title}
        </Text>
        {caption ? (
          <Text numberOfLines={1} variant="caption" color="contentSecondary">
            {caption}
          </Text>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        style={{
          minHeight: theme.size.hitTarget,
          borderRadius: theme.radius.pill,
          paddingHorizontal: theme.space.lg,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.color.fillPrimary,
        }}
      >
        <Text variant="label" color="contentInverse">
          {pillLabel}
        </Text>
      </View>
    </Pressable>
  );
}

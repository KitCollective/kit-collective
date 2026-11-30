import { Pressable as NativePressable, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Crest, Text } from "@/ui";
import { pressStyle } from "@/ui/pressable-style";
import type { JerseyHeaderView } from "./jersey-detail-view-model";
import { jerseyHeaderStyle } from "./jersey-header-style";

export type JerseyHeaderProps = {
  header: JerseyHeaderView;
  crestUri?: string | null;
  crestHeaders?: Record<string, string>;
  /** True while a save is in flight: the targets stay, but do nothing. */
  disabled?: boolean;
  onClubPress: () => void;
  onSeasonPress: () => void;
  onTypePress: () => void;
  onPlayerPress: () => void;
};

/** Crest, club, type and player, season. Each is a target that changes that fact. */
export function JerseyHeader({
  header,
  crestUri,
  crestHeaders,
  disabled = false,
  onClubPress,
  onSeasonPress,
  onTypePress,
  onPlayerPress,
}: JerseyHeaderProps) {
  const theme = useKitTheme();
  const { fontScale } = useWindowDimensions();
  const style = jerseyHeaderStyle(theme, { title: header.title, fontScale });

  return (
    <View style={style.container} testID="jersey-detail-title">
      <Crest uri={crestUri} headers={crestHeaders} name={header.title} size="xl" plate />
      <View style={style.text}>
        <NativePressable
          testID="jersey-detail-club"
          accessibilityRole="button"
          accessibilityLabel={header.club.accessibilityLabel}
          accessibilityHint={header.club.accessibilityHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onClubPress}
          style={({ pressed }) => [style.name, pressStyle(theme, { pressed })]}
        >
          <Text variant="title">{header.title}</Text>
        </NativePressable>
        <View style={style.details}>
          {header.details.map((detail, index) => (
            <NativePressable
              key={detail.key}
              testID={
                detail.key === "type" ? "jersey-detail-fact-type" : "jersey-detail-player-row"
              }
              accessibilityRole="button"
              accessibilityLabel={detail.accessibilityLabel}
              accessibilityHint={detail.accessibilityHint}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={detail.key === "type" ? onTypePress : onPlayerPress}
              style={({ pressed }) => [style.detail, pressStyle(theme, { pressed })]}
            >
              <Text variant="caption" color="contentSecondary">
                {index < header.details.length - 1 ? `${detail.text},` : detail.text}
              </Text>
            </NativePressable>
          ))}
        </View>
      </View>
      <NativePressable
        testID="jersey-detail-season"
        accessibilityRole="button"
        accessibilityLabel={header.seasonTarget.accessibilityLabel}
        accessibilityHint={header.seasonTarget.accessibilityHint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onSeasonPress}
        style={({ pressed }) => [style.season, pressStyle(theme, { pressed })]}
      >
        <Text variant="season">{header.season}</Text>
      </NativePressable>
    </View>
  );
}

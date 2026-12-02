import type { VisionSeasonSuggestion } from "@kit/api-contract";
import { View } from "react-native";
import { seasonStripStyle } from "@/capture/capture-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Pressable, Stack, Text } from "@/ui";

type ConfirmSeasonStripProps = {
  /** Best first, at least one. Nothing is chosen for the collector. */
  seasons: VisionSeasonSuggestion[];
  onChoose: (season: VisionSeasonSuggestion) => void;
  /** Anden: opens the season picker. */
  onOther: () => void;
};

/**
 * Hvilken sæson? (Confirm and Save, Revision 2026-12-02): the suggested seasons
 * in the strip of the size row, then Anden. Cells that no longer fit wrap.
 */
export function ConfirmSeasonStrip({ seasons, onChoose, onOther }: ConfirmSeasonStripProps) {
  const style = seasonStripStyle(useKitTheme());

  return (
    <Stack gap="sm">
      <Text variant="label" accessibilityRole="header">
        {copy.capture.identity.whichSeason}
      </Text>
      <View style={style.track}>
        {seasons.map((season, index) => (
          <View key={season.seasonId} style={style.item}>
            <Pressable
              testID={`confirm-season-${index}`}
              haptic="commit"
              accessibilityLabel={season.label}
              onPress={() => onChoose(season)}
            >
              <View style={style.cell}>
                <Text variant="seasonSm" numberOfLines={1}>
                  {season.label}
                </Text>
              </View>
            </Pressable>
          </View>
        ))}
        <View style={style.otherItem}>
          <Pressable
            testID="confirm-season-other"
            accessibilityLabel={copy.capture.identity.otherSeason}
            onPress={onOther}
          >
            <View style={style.cell}>
              <Text variant="headingSm" color="contentSecondary">
                {`${copy.capture.identity.otherSeason} ›`}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>
    </Stack>
  );
}

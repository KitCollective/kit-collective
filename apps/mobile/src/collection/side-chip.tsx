import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import type { SideChip } from "@/collection/collection-view-model";
import { sideChipAccessibilityLabel } from "@/collection/side-chip-model";
import { sideChipsStyle } from "@/collection/side-chip-style";
import { useKitTheme } from "@/kit-theme";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import { Crest, Pressable, Text } from "@/ui";

type SideChipsProps = {
  /** "Alle N" first, then the sides (`sideChips` in the view model). */
  chips: SideChip[];
  accessToken: string | null;
  /** A side chip opens that side's page. "Alle" is where Samling already is. */
  onOpenSide: (sideKey: string) => void;
};

/** One chip per side, scrolling sideways under the swipe lock so a swipe never changes tab. */
export function SideChips({ chips, accessToken, onOpenSide }: SideChipsProps) {
  const style = sideChipsStyle(useKitTheme());
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <View testID="side-chips">
      <SwipeLockedScrollView
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={style.content}
      >
        {chips.map((chip) => {
          const selected = chip.kind === "all";
          const textColor = selected ? "contentInverse" : "contentPrimary";
          return (
            <Pressable
              key={chip.key}
              testID={`side-chip-${chip.key}`}
              accessibilityLabel={sideChipAccessibilityLabel(chip)}
              accessibilityState={{ selected }}
              onPress={() => {
                if (chip.kind === "side") {
                  onOpenSide(chip.key);
                }
              }}
            >
              <View style={style.target}>
                <View style={[style.chip, selected && style.selected]}>
                  {chip.kind === "side" ? (
                    <Crest
                      name={chip.label}
                      uri={chip.markUrl ? resolvePhotoUrl(chip.markUrl) : undefined}
                      headers={headers}
                      plate
                    />
                  ) : null}
                  <Text variant="label" color={textColor} numberOfLines={1}>
                    {chip.label}
                  </Text>
                  <Text variant="caption" color={selected ? "contentInverse" : "contentSecondary"}>
                    {chip.count}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </SwipeLockedScrollView>
    </View>
  );
}

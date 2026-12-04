import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, Pressable as NativePressable, View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { resolvePhotoUrl } from "@/api/collection";
import type { CrestFilter } from "@/collection/collection-view-model";
import {
  crestFilterBarStyle,
  type FilterLayout,
  underlineOffset,
} from "@/collection/crest-filter-bar-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import { Crest, IconButton, Text } from "@/ui";

type CrestFilterBarProps = {
  crests: CrestFilter[];
  /** The chosen crest; null is Alle. */
  selected: string | null;
  accessToken: string | null;
  onSelect: (teamKey: string | null) => void;
  /** Opens Vis og sortér. */
  onViewControlPress: () => void;
};

const ALL = "all";

export function CrestFilterBar({
  crests,
  selected,
  accessToken,
  onSelect,
  onViewControlPress,
}: CrestFilterBarProps) {
  const theme = useKitTheme();
  const style = crestFilterBarStyle(theme);
  const [layouts, setLayouts] = useState<Record<string, FilterLayout>>({});
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const offset = underlineOffset(layouts, selected ?? ALL, style.underline.width);

  const measure = (key: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((current) => ({ ...current, [key]: { x, width } }));
  };

  const filter = (key: string, name: string, teamKey: string | null, face: ReactNode) => (
    <NativePressable
      key={key}
      testID={`crest-filter-${key}`}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: selected === teamKey }}
      onPress={() => onSelect(teamKey)}
      onLayout={measure(key)}
      style={style.item}
    >
      <View style={style.face}>{face}</View>
      <View style={style.underlineSlot} />
    </NativePressable>
  );

  return (
    <View testID="crest-filter-bar" style={style.bar}>
      <View style={style.control}>
        <IconButton
          icon="options-outline"
          label={copy.collection.viewSort.title}
          testID="collection-view-control"
          onPress={onViewControlPress}
        />
      </View>
      <SwipeLockedScrollView
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={style.content}
      >
        {filter(
          ALL,
          copy.collection.crestFilter.all,
          null,
          <Text variant="seasonSm" color={selected ? "contentSecondary" : "contentPrimary"}>
            {copy.collection.crestFilter.allPrint}
          </Text>,
        )}
        {crests.map((crest) =>
          filter(
            crest.key,
            crest.name,
            crest.key,
            <Crest
              name={crest.name}
              uri={crest.markUrl ? resolvePhotoUrl(crest.markUrl) : undefined}
              headers={headers}
              size="lg"
              plate
            />,
          ),
        )}
        {offset === null ? null : (
          <Animated.View
            pointerEvents="none"
            style={{
              ...style.underline,
              transform: [{ translateX: offset }],
              transitionProperty: "transform",
              transitionDuration: style.duration,
              transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
            }}
          />
        )}
      </SwipeLockedScrollView>
    </View>
  );
}

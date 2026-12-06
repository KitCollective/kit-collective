import { useMemo, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { resolvePhotoUrl } from "@/api/collection";
import type { CollectionTile } from "@/collection/collection-view-model";
import { forwardOrOpen, jerseyRailStyle, railLayout } from "@/collection/jersey-rail-style";
import {
  groupForRail,
  RAIL_GROUPINGS,
  type RailGroup,
  type RailGrouping,
} from "@/collection/rail-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy, localeTag } from "@/locales";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import { Pressable, Text, TextTabs } from "@/ui";
import { jerseyTileLabel } from "@/ui/jersey-tile-style";

type JerseyRailProps = {
  jerseys: Parameters<typeof groupForRail>[0];
  accessToken: string | null;
  /** Room for the native tab bar under the last group. */
  bottomInset: number;
  onOpen: (jerseyId: string) => void;
};

export function JerseyRail({ jerseys, accessToken, bottomInset, onOpen }: JerseyRailProps) {
  const style = jerseyRailStyle(useKitTheme());
  const [grouping, setGrouping] = useState<RailGrouping>("team");
  const [forward, setForward] = useState<string | null>(null);
  const groups = useMemo(() => groupForRail(jerseys, grouping), [jerseys, grouping]);
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const tabs = RAIL_GROUPINGS.map((value) => ({
    value,
    label: copy.collection.railGroupings[value],
    testID: `rail-group-${value}`,
  }));

  const press = (jerseyId: string) => {
    const next = forwardOrOpen(forward, jerseyId);
    setForward(next.forward);
    if (next.open) {
      onOpen(next.open);
    }
  };

  return (
    <>
      <TextTabs
        tabs={tabs}
        value={grouping}
        onChange={(next) => {
          setGrouping(next);
          setForward(null);
        }}
      />
      <ScrollView
        testID="collection-rail"
        contentContainerStyle={[style.content, { paddingBottom: bottomInset }]}
      >
        {groups.map((group) => (
          <RailGroupRow
            key={group.key}
            group={group}
            forward={forward}
            headers={headers}
            onPress={press}
          />
        ))}
      </ScrollView>
    </>
  );
}

function SlicePhoto({ tile, headers }: { tile: CollectionTile; headers?: Record<string, string> }) {
  const style = jerseyRailStyle(useKitTheme());
  const photo = tile.jersey.photos[0];

  return photo ? (
    <Image
      source={{ uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers }}
      resizeMode="cover"
      style={style.photo}
    />
  ) : null;
}

type RailGroupRowProps = {
  group: RailGroup;
  forward: string | null;
  headers?: Record<string, string>;
  onPress: (jerseyId: string) => void;
};

function RailGroupRow({ group, forward, headers, onPress }: RailGroupRowProps) {
  const theme = useKitTheme();
  const style = jerseyRailStyle(theme);
  const index = group.tiles.findIndex((tile) => tile.id === forward);
  const layout = railLayout(theme, group.tiles.length, index < 0 ? null : index);
  const shown = group.tiles[index];
  const easing = cubicBezier(...theme.motion.easing.out);

  return (
    <View>
      <View style={style.heading}>
        <Text variant="season" accessibilityRole="header" accessibilityLabel={group.label}>
          {group.label.toLocaleUpperCase(localeTag())}
        </Text>
      </View>
      <View style={style.rail} />
      <SwipeLockedScrollView showsHorizontalScrollIndicator={false}>
        <View>
          <View style={{ width: layout.width, height: layout.height }}>
            {group.tiles.map((tile, position) => {
              const slice = layout.slices[position];
              if (!slice) {
                return null;
              }
              const size = { width: slice.width, height: slice.height };
              return (
                <Animated.View
                  key={tile.id}
                  style={{
                    ...style.place,
                    transform: [{ translateX: slice.x }],
                    transitionProperty: style.motion.moves,
                    transitionDuration: style.motion.duration,
                    transitionTimingFunction: easing,
                  }}
                >
                  <Pressable
                    testID={`rail-jersey-${tile.id}`}
                    haptic={slice.isForward ? undefined : "commit"}
                    accessibilityLabel={jerseyTileLabel(tile)}
                    accessibilityState={{ selected: slice.isForward }}
                    onPress={() => onPress(tile.id)}
                  >
                    {slice.isForward ? (
                      <Animated.View
                        key="forward"
                        style={{
                          ...style.forward,
                          ...size,
                          animationName: { from: style.motion.enterFrom },
                          animationDuration: style.motion.duration,
                          animationTimingFunction: easing,
                        }}
                      >
                        <View style={style.forwardClip}>
                          <SlicePhoto tile={tile} headers={headers} />
                        </View>
                      </Animated.View>
                    ) : (
                      <View style={[style.slice, size]}>
                        <SlicePhoto tile={tile} headers={headers} />
                      </View>
                    )}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          {shown ? (
            <View
              testID="rail-caption"
              style={[style.caption, { paddingLeft: layout.captionLeft }]}
            >
              <Text variant="seasonSm">{shown.season}</Text>
              <Text variant="caption" color="contentSecondary">
                {[shown.club, shown.detail].filter(Boolean).join(", ")}
              </Text>
            </View>
          ) : null}
        </View>
      </SwipeLockedScrollView>
    </View>
  );
}

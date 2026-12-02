import { useState } from "react";
import {
  type LayoutChangeEvent,
  Pressable as NativePressable,
  ScrollView,
  View,
} from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { localeTag } from "@/locales";
import { pressStyle } from "./pressable-style";
import { seasonItemStyle, seasonTabsStyle } from "./season-tabs-style";
import { Text } from "./text";
import { type TabLayout, underlineFor } from "./text-tabs-style";

export type SeasonTabsProps = {
  /** Alle first, then the seasons, newest first. */
  tabs: readonly { value: string; label: string; testID?: string }[];
  value: string;
  onChange: (value: string) => void;
  testID?: string;
};

/** `TextTabs` `season`: the seasons as one line of print that scrolls sideways. */
export function SeasonTabs({ tabs, value, onChange, testID }: SeasonTabsProps) {
  const theme = useKitTheme();
  const style = seasonTabsStyle(theme);
  const [layouts, setLayouts] = useState<Record<string, TabLayout>>({});
  const underline = underlineFor(layouts, value);

  const measure = (tab: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((current) => ({ ...current, [tab]: { x, width } }));
  };

  return (
    <View testID={testID} style={style.frame}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style.scroll}>
        <View accessibilityRole="tablist" style={style.row}>
          {tabs.map((tab) => {
            const selected = tab.value === value;
            const { item, text } = seasonItemStyle(theme, { selected });
            return (
              <NativePressable
                key={tab.value}
                testID={tab.testID}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                onPress={() => onChange(tab.value)}
                onLayout={measure(tab.value)}
                style={item}
              >
                {({ pressed }) => (
                  <View style={pressStyle(theme, { pressed })}>
                    <Text {...text}>{tab.label.toLocaleUpperCase(localeTag())}</Text>
                  </View>
                )}
              </NativePressable>
            );
          })}
          {underline ? (
            <Animated.View
              pointerEvents="none"
              style={{
                ...style.underline,
                width: underline.width,
                transform: [{ translateX: underline.x }],
                transitionProperty: ["transform", "width"],
                transitionDuration: style.duration,
                transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
              }}
            />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

import { useState } from "react";
import { type LayoutChangeEvent, Pressable as NativePressable, View } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { useKitTheme } from "@/kit-theme";
import { Text } from "./text";
import { type TabLayout, textTabsStyle, underlineFor, underlineTop } from "./text-tabs-style";

export type TextTabsProps<T extends string> = {
  tabs: readonly { value: T; label: string; testID?: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function TextTabs<T extends string>({ tabs, value, onChange }: TextTabsProps<T>) {
  const theme = useKitTheme();
  const style = textTabsStyle(theme);
  const [layouts, setLayouts] = useState<Record<string, TabLayout>>({});
  const underline = underlineFor(layouts, value);
  const top = underline ? underlineTop(underline, theme.size.rail) : null;

  const measure = (tab: string) => (event: LayoutChangeEvent) => {
    const layout = event.nativeEvent.layout;
    setLayouts((current) => ({ ...current, [tab]: layout }));
  };

  return (
    <View accessibilityRole="tablist" style={style.row}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <NativePressable
            key={tab.value}
            testID={tab.testID}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            onLayout={measure(tab.value)}
            style={style.tab}
          >
            <Text variant="headingSm" color={selected ? "contentPrimary" : "contentSecondary"}>
              {tab.label}
            </Text>
          </NativePressable>
        );
      })}
      {underline && top !== null ? (
        <Animated.View
          pointerEvents="none"
          style={{
            ...style.underline,
            width: underline.width,
            transform: [{ translateX: underline.x }, { translateY: top }],
            transitionProperty: ["transform", "width"],
            transitionDuration: style.duration,
            transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
          }}
        />
      ) : null}
    </View>
  );
}

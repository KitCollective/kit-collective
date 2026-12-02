import { useEffect, useRef } from "react";
import {
  Pressable as NativePressable,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  View,
} from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import type { WheelItem } from "./birthday";
import { wheelStyle } from "./profile-style";

/** One column of the date wheel. Scrolls and snaps; screen readers step it up and down. */
export function WheelColumn({
  items,
  value,
  onChange,
  label,
  testID,
}: {
  items: WheelItem[];
  value: number;
  onChange: (value: number) => void;
  label: string;
  testID?: string;
}) {
  const theme = useKitTheme();
  const style = wheelStyle(theme);
  const scroll = useRef<ScrollViewInstance>(null);
  const index = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );

  useEffect(() => {
    scroll.current?.scrollTo({ y: index * style.rowHeight, animated: false });
  }, [index, style.rowHeight]);

  const pick = (position: number) => {
    const item = items[Math.min(items.length - 1, Math.max(0, position))];
    if (item && item.value !== value) {
      performHaptic(theme, "step");
      onChange(item.value);
    }
  };

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    pick(Math.round(event.nativeEvent.contentOffset.y / style.rowHeight));

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: items[index]?.label }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) =>
        pick(index + (event.nativeEvent.actionName === "increment" ? 1 : -1))
      }
      style={style.column}
    >
      <ScrollView
        ref={scroll}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={style.rowHeight}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * style.rowHeight }}
        contentContainerStyle={style.columnContent}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
      >
        {items.map((item, position) => (
          <NativePressable key={item.value} onPress={() => pick(position)} style={style.item}>
            <Text
              variant={item.value === value ? "heading" : "body"}
              color={item.value === value ? "contentPrimary" : "contentSecondary"}
              allowFontScaling={false}
            >
              {item.label}
            </Text>
          </NativePressable>
        ))}
      </ScrollView>
    </View>
  );
}

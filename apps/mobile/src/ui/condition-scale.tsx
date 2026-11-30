import { JERSEY_CONDITIONS, type JerseyCondition } from "@kit/domain";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cubicBezier,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { conditionAtPosition, stepCondition } from "./condition-scale-math";
import { type ConditionScaleSurface, conditionScaleStyle } from "./condition-scale-style";
import { Text } from "./text";

/** How far a finger moves sideways before it is a drag, and up or down before it is a scroll. */
const DRAG_ACTIVATE = 4;
const DRAG_FAIL = 12;

export type ConditionScaleProps = {
  /** Null while nothing is chosen. */
  value: JerseyCondition | null;
  /** Every new value: tapped, passed over while dragging, or stepped by a screen reader. */
  onChange: (value: JerseyCondition) => void;
  /** A finger has chosen and lifted. Never called for a screen reader step. */
  onRelease?: (value: JerseyCondition) => void;
  /** What is being rated, for screen readers. */
  label: string;
  /** The value in words, for screen readers. */
  valueText: string;
  /** What the two ends mean, for screen readers. */
  hint?: string;
  /** Captions under the two ends. */
  lowEnd?: string;
  highEnd?: string;
  testID?: string;
  /** What the row sits on. */
  surface?: ConditionScaleSurface;
};

/**
 * A whole number from 1 to 10: tap a number or drag along the row. The cells are narrower
 * than a hit target, so the row is also one adjustable control for screen readers.
 */
export function ConditionScale({
  value,
  onChange,
  onRelease,
  label,
  valueText,
  hint,
  lowEnd,
  highEnd,
  testID,
  surface,
}: ConditionScaleProps) {
  const theme = useKitTheme();
  const style = conditionScaleStyle(theme, { surface });
  const [width, setWidth] = useState(0);
  const cellWidth = Math.max(width - theme.space.xs * 2, 0) / JERSEY_CONDITIONS.length;

  // The gesture reports faster than the owner re-renders.
  const chosen = useRef(value);
  chosen.current = value;
  const dragging = useRef(false);
  const placed = useRef(false);
  const thumbX = useSharedValue(0);

  const reduced = theme.motion.reduced;
  const spring = theme.motion.spring.release;

  useEffect(() => {
    if (value === null || cellWidth <= 0) {
      placed.current = false;
      return;
    }
    if (dragging.current) {
      return;
    }
    const rest = (value - 1) * cellWidth;
    // The thumb appears where it belongs; it only travels between two choices.
    thumbX.set(reduced || !placed.current ? rest : withSpring(rest, spring));
    placed.current = true;
  }, [value, cellWidth, reduced, spring, thumbX]);

  const choose = (next: JerseyCondition) => {
    if (next === chosen.current) {
      return;
    }
    chosen.current = next;
    performHaptic(theme, "step");
    onChange(next);
  };

  const at = (x: number) => conditionAtPosition(x, width, theme.space.xs);

  const follow = (x: number) => {
    const next = at(x);
    if (next === null) {
      return;
    }
    if (!reduced) {
      const free = x - theme.space.xs - cellWidth / 2;
      thumbX.set(Math.min(Math.max(free, 0), cellWidth * (JERSEY_CONDITIONS.length - 1)));
    }
    choose(next);
  };

  const release = (x: number) => {
    dragging.current = false;
    const next = at(x);
    if (next === null) {
      return;
    }
    choose(next);
    const rest = (next - 1) * cellWidth;
    thumbX.set(reduced ? rest : withSpring(rest, spring));
    onRelease?.(next);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-DRAG_ACTIVATE, DRAG_ACTIVATE])
    .failOffsetY([-DRAG_FAIL, DRAG_FAIL])
    .onStart((event) => {
      dragging.current = true;
      follow(event.x);
    })
    .onUpdate((event) => follow(event.x))
    .onEnd((event) => release(event.x))
    .onFinalize(() => {
      dragging.current = false;
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event, success) => {
      if (success) {
        release(event.x);
      }
    });

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: thumbX.get() }] }));

  return (
    <View>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View
          testID={testID}
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: valueText }}
          accessibilityHint={hint}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            if (action === "increment" || action === "decrement") {
              choose(stepCondition(chosen.current, action));
            }
          }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={style.track}
        >
          {value !== null && cellWidth > 0 ? (
            <Animated.View style={[style.thumb, { width: cellWidth }, thumbStyle]} />
          ) : null}
          {JERSEY_CONDITIONS.map((condition) => (
            <View key={condition} style={style.cell}>
              <Animated.View
                style={{
                  transform: [{ scale: condition === value ? style.chosenScale : 1 }],
                  transitionProperty: "transform",
                  transitionDuration: theme.motion.duration.quick,
                  transitionTimingFunction: cubicBezier(...theme.motion.easing.out),
                }}
              >
                <Text
                  variant="seasonSm"
                  numberOfLines={1}
                  maxFontSizeMultiplier={style.digitMaxScale}
                >
                  {condition}
                </Text>
              </Animated.View>
            </View>
          ))}
        </View>
      </GestureDetector>
      {lowEnd || highEnd ? (
        <View style={style.ends} accessibilityElementsHidden importantForAccessibility="no">
          <Text variant="caption" color="contentSecondary">
            {lowEnd}
          </Text>
          <Text variant="caption" color="contentSecondary">
            {highEnd}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

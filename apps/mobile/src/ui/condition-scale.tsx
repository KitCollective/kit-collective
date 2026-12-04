import { Ionicons } from "@expo/vector-icons";
import type { JerseyCondition } from "@kit/domain";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { performHaptic, useKitTheme } from "@/kit-theme";
import {
  conditionAtPosition,
  STAR_COUNT,
  type StarFill,
  starFill,
  starOf,
  stepCondition,
} from "./condition-scale-math";
import { conditionScaleStyle } from "./condition-scale-style";
import { conditionScaleNumber, conditionScaleSpoken, conditionWord } from "./condition-scale-words";
import { Text } from "./text";

/** How far a finger moves sideways before it is a drag, and up or down before it is a scroll. */
const DRAG_ACTIVATE = 4;
const DRAG_FAIL = 12;

const STARS = Array.from({ length: STAR_COUNT }, (_, index) => index);

export type ConditionScaleProps = {
  /** Null while nothing is chosen. */
  value: JerseyCondition | null;
  /** Every new value: tapped, passed over while dragging, or stepped by a screen reader. */
  onChange: (value: JerseyCondition) => void;
  /** A finger has chosen and lifted. Never called for a screen reader step. */
  onRelease?: (value: JerseyCondition) => void;
  /** What is being rated, for screen readers. */
  label: string;
  testID?: string;
};

/**
 * The 1–10 condition as five stars with halves: tap a half or drag across, and the fill
 * follows the finger. The number and one word under the stars say what the value means.
 * For screen readers the row is one adjustable control.
 */
export function ConditionScale({ value, onChange, onRelease, label, testID }: ConditionScaleProps) {
  const theme = useKitTheme();
  const style = conditionScaleStyle(theme);
  const starWidth = style.star.width;

  // The gesture reports faster than the owner re-renders.
  const chosen = useRef(value);
  chosen.current = value;
  // The star a finger last moved the value into, counted so each half step grows it again.
  const [pulse, setPulse] = useState({ star: -1, count: 0 });

  const choose = (next: JerseyCondition, byFinger: boolean) => {
    if (next === chosen.current) {
      return;
    }
    chosen.current = next;
    performHaptic(theme, "step");
    if (byFinger) {
      setPulse((last) => ({ star: starOf(next), count: last.count + 1 }));
    }
    onChange(next);
  };

  const follow = (x: number) => choose(conditionAtPosition(x, starWidth), true);

  const release = (x: number) => {
    const next = conditionAtPosition(x, starWidth);
    choose(next, true);
    onRelease?.(next);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-DRAG_ACTIVATE, DRAG_ACTIVATE])
    .failOffsetY([-DRAG_FAIL, DRAG_FAIL])
    .onStart((event) => follow(event.x))
    .onUpdate((event) => follow(event.x))
    .onEnd((event) => release(event.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event, success) => {
      if (success) {
        release(event.x);
      }
    });

  return (
    <View>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View
          testID={testID}
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: conditionScaleSpoken(value) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            if (action === "increment" || action === "decrement") {
              choose(stepCondition(chosen.current, action), false);
            }
          }}
          style={style.stars}
        >
          {STARS.map((index) => (
            <Star
              key={index}
              fill={starFill(value, index)}
              pulse={pulse.star === index ? pulse.count : 0}
            />
          ))}
        </View>
      </GestureDetector>
      <Reading value={value} />
    </View>
  );
}

/** One 44 pt star. A new `pulse` grows it to 1.1, and it settles without overshoot. */
function Star({ fill, pulse }: { fill: StarFill; pulse: number }) {
  const theme = useKitTheme();
  const style = conditionScaleStyle(theme);
  const scale = useSharedValue(1);
  const { activeScale, settle } = style;
  const { duration, easing } = theme.motion;

  useEffect(() => {
    if (pulse === 0 || activeScale === 1) {
      return;
    }
    scale.set(
      withSequence(
        withTiming(activeScale, { duration: duration.press, easing: Easing.bezier(...easing.out) }),
        withSpring(1, settle),
      ),
    );
  }, [pulse, activeScale, settle, duration.press, easing.out, scale]);

  const grown = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={[style.star, grown]}>
      <Ionicons name="star-outline" size={style.glyph} color={style.outlineColor} />
      {fill === "empty" ? null : (
        <View style={style.fill}>
          <Ionicons
            name={fill === "full" ? "star" : "star-half"}
            size={style.glyph}
            color={style.filledColor}
          />
        </View>
      )}
    </Animated.View>
  );
}

/** "9/10 Næsten som ny" under the stars; it fades up whenever the value changes. */
function Reading({ value }: { value: JerseyCondition | null }) {
  const theme = useKitTheme();
  const style = conditionScaleStyle(theme);
  const opacity = useSharedValue(1);
  const shown = useRef(value);
  const { fadeFrom } = style;
  const { duration, easing } = theme.motion;

  useEffect(() => {
    if (shown.current === value) {
      return;
    }
    shown.current = value;
    opacity.set(
      withSequence(
        withTiming(fadeFrom, { duration: 0 }),
        withTiming(1, { duration: duration.quick, easing: Easing.bezier(...easing.out) }),
      ),
    );
  }, [value, fadeFrom, duration.quick, easing.out, opacity]);

  const faded = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const number = conditionScaleNumber(value);

  return (
    <Animated.View
      style={[style.reading, faded]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {number === null ? null : <Text variant="seasonSm">{number}</Text>}
      <Text variant="label" color={number === null ? "contentSecondary" : "contentPrimary"}>
        {conditionWord(value)}
      </Text>
    </Animated.View>
  );
}

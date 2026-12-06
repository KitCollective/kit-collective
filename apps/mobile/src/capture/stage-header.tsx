import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { type FlowStep, flowFraction, headerBack } from "@/capture/stageHeader";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, IconButton, Inline, Inset, Stack, Text } from "@/ui";
import { stageHeaderStyle } from "./stage-header-style";

type StageHeaderProps = {
  /** Where the flow is; the bar maps it onto one fill for the whole flow. */
  step: FlowStep;
  /** Vision is still working: back leaves without stopping anything. */
  working: boolean;
  title: string;
  /** Left of the counter on the line under the title. */
  line?: string;
  counter: string;
  /** What is in progress, for screen readers. */
  progressLabel: string;
  /** Leaves the flow; the session is kept as it is. None while the flow cannot be left. */
  onBack?: () => void;
  /**
   * While `working`, back reads this as a pill instead of a round button ("Gå ud – vi giver
   * besked", Revision 2026-12-04 · upload først, løbende trøjer).
   */
  leaveLabel?: string;
  /** On the whole header; flows use it to see that the screen is up. */
  testID: string;
  backTestID: string;
  lineTestID?: string;
  counterTestID?: string;
};

/**
 * The add flow's header (Trøjerummet 6, Revision 2026-12-03 · Ét flow): the round back button and
 * one progress bar for the whole flow share one row, with the title and one counter line under
 * it. The bar never resets, and it never goes back while this header is on screen.
 */
export function StageHeader({
  step,
  working,
  title,
  line,
  counter,
  progressLabel,
  onBack,
  leaveLabel,
  testID,
  backTestID,
  lineTestID,
  counterTestID,
}: StageHeaderProps) {
  const theme = useKitTheme();
  const style = stageHeaderStyle(theme);
  const reduced = theme.motion.reduced;
  const ease = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);

  const highest = useRef(0);
  highest.current = Math.max(highest.current, flowFraction(step));
  const fraction = highest.current;

  const back = headerBack({ beat: step.beat, working });
  const backShown = back !== "hidden" && onBack !== undefined;

  const [trackWidth, setTrackWidth] = useState(0);
  const fill = useSharedValue(fraction);
  const backOpacity = useSharedValue(backShown ? 1 : 0);

  useEffect(() => {
    fill.set(
      reduced
        ? fraction
        : withTiming(fraction, { duration: theme.motion.duration.base, easing: ease }),
    );
  }, [ease, fill, fraction, reduced, theme.motion.duration.base]);

  useEffect(() => {
    const to = backShown ? 1 : 0;
    backOpacity.set(
      reduced ? to : withTiming(to, { duration: theme.motion.duration.base, easing: ease }),
    );
  }, [backOpacity, backShown, ease, reduced, theme.motion.duration.base]);

  // The fill is the track's full width, slid left: only `transform` moves, and its round end stays round.
  const fillMove = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - fill.get()) * trackWidth }],
  }));
  const backFade = useAnimatedStyle(() => ({ opacity: backOpacity.get() }));

  return (
    <Inset x="lg">
      <Stack gap="sm" testID={testID}>
        <Inline gap="md">
          {/* The slot keeps its place when the button fades, so the bar never jumps. */}
          <Animated.View
            style={[style.backSlot, backFade]}
            pointerEvents={backShown ? "auto" : "none"}
            accessibilityElementsHidden={!backShown}
            importantForAccessibility={backShown ? "auto" : "no-hide-descendants"}
          >
            {onBack && back === "background" && leaveLabel ? (
              <Button
                size="compact"
                icon="chevron-back"
                label={leaveLabel}
                testID={backTestID}
                onPress={onBack}
              />
            ) : onBack ? (
              <IconButton
                variant="soft"
                icon="chevron-back"
                label={
                  back === "background"
                    ? copy.capture.stage.continueInBackground
                    : copy.capture.common.close
                }
                testID={backTestID}
                onPress={onBack}
              />
            ) : null}
          </Animated.View>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={progressLabel}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
            style={style.track}
            onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          >
            {trackWidth > 0 ? <Animated.View style={[style.fill, fillMove]} /> : null}
          </View>
        </Inline>
        <CrossfadeTitle title={title} />
        <Inline justify="between" align="start" gap="sm" wrap>
          {line ? (
            <Text variant="caption" color="contentSecondary" testID={lineTestID}>
              {line}
            </Text>
          ) : null}
          <Text variant="caption" color="contentSecondary" testID={counterTestID}>
            {counter}
          </Text>
        </Inline>
      </Stack>
    </Inset>
  );
}

/**
 * A new title crossfades over the old one (200 ms), with no moment of empty title between them.
 * The outgoing title lies over the new one and only fades, so the line height never jumps.
 */
function CrossfadeTitle({ title }: { title: string }) {
  const theme = useKitTheme();
  const [shown, setShown] = useState<{ title: string; previous: string | null; turn: number }>(
    () => ({ title, previous: null, turn: 0 }),
  );
  if (shown.title !== title) {
    setShown((current) => ({ title, previous: current.title, turn: current.turn + 1 }));
  }
  const reduced = theme.motion.reduced;
  const fade = theme.motion.duration.base;
  const easing = Easing.bezier(...theme.motion.easing.out);

  return (
    <View>
      <Animated.View
        key={`in-${shown.turn}`}
        entering={shown.turn === 0 || reduced ? undefined : FadeIn.duration(fade).easing(easing)}
      >
        <Text variant="screenTitleSm" accessibilityRole="header" numberOfLines={2}>
          {shown.title}
        </Text>
      </Animated.View>
      {shown.previous !== null && !reduced ? (
        <OutgoingTitle
          key={`out-${shown.turn}`}
          title={shown.previous}
          duration={Math.round(fade * 0.8)}
          onGone={() =>
            setShown((current) =>
              current.turn === shown.turn ? { ...current, previous: null } : current,
            )
          }
        />
      ) : null}
    </View>
  );
}

function OutgoingTitle({
  title,
  duration,
  onGone,
}: {
  title: string;
  duration: number;
  onGone: () => void;
}) {
  const theme = useKitTheme();
  const opacity = useSharedValue(1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: fades once, when the title is replaced.
  useEffect(() => {
    opacity.set(
      withTiming(0, { duration, easing: Easing.bezier(...theme.motion.easing.out) }, (finished) => {
        if (finished) {
          scheduleOnRN(onGone);
        }
      }),
    );
  }, []);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: "absolute", top: 0, left: 0, right: 0 }, fade]}
    >
      <Text variant="screenTitleSm" numberOfLines={2}>
        {title}
      </Text>
    </Animated.View>
  );
}

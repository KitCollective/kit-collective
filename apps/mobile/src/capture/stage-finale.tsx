import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useAt } from "@/capture/stage-clock";
import { stageFade } from "@/capture/stage-fade";
import {
  countUp,
  FINALE_CARDS,
  type FinaleJersey,
  type FinalePlan,
  type FinaleTiming,
  type FinaleView,
  fanRest,
  finaleCard,
  landingHaptic,
} from "@/capture/stage-finale-model";
import { performHaptic, useKitTheme } from "@/kit-theme";
import type { Theme } from "@/kit-theme/theme";
import { Button, Inline, Inset, Stack, Text } from "@/ui";

/** A card lands from this a little bigger and settles to 1. */
const SETTLE_FROM = 1.02;
/** Each gathered card lies a little askew, so the stack looks laid by hand (degrees). */
const STACK_TILT = [-4, 5, -2, 3, -5, 2, -1, 4] as const;

/** Where a row's front photo was on screen at the tap, in the finale's frame. */
export type CardStart = { x: number; y: number; width: number };

function finaleStyle(theme: Theme, width: number) {
  const cardWidth = finaleCard(theme.size.rowTall * 2, width);
  const cardHeight = cardWidth / theme.size.tileAspect;
  return {
    cardWidth,
    cardHeight,
    screenWidth: width,
    /** The stack's centre. */
    centre: { x: width / 2, y: theme.space.lg + cardHeight / 2 },
    /** Room the cards take above the number, with the fan's lower sides. */
    stackZone: { minHeight: cardHeight + theme.space.xxl },
    card: {
      position: "absolute" as const,
      left: 0,
      top: 0,
      width: cardWidth,
      // Holds a photo, no text: its size comes from the width and the tile's shape.
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.md,
      borderWidth: theme.size.rail,
      borderColor: theme.color.surface,
      backgroundColor: theme.color.fillSecondary,
      ...theme.elevation.selected,
    },
    image: { flex: 1, width: "100%" as const, borderRadius: theme.radius.sm },
    best: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      padding: theme.space.md,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    bestPhoto: {
      width: theme.size.avatar.md,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.sm,
      borderWidth: theme.space.xxs,
      borderColor: theme.color.surface,
    },
  };
}

type FinaleStyle = ReturnType<typeof finaleStyle>;

type StageFinaleProps = {
  /** The jerseys the tap sent to be saved, in the rows' order. */
  jerseys: readonly FinaleJersey[];
  /** Where each one's front photo stood at the tap; null until measured, or when it was not. */
  starts: Readonly<Record<string, CardStart>> | null;
  /** The finale's width, the stage's. */
  width: number;
  view: FinaleView;
  /** The saved and the failed jerseys, once the saves have answered. */
  saved: ReadonlySet<string> | null;
  /** Ms since epoch: the tap. */
  tapAt: number;
  plan: FinalePlan;
  timing: FinaleTiming;
  retrying: boolean;
  onSee: () => void;
  onRest: () => void;
  onRetry: () => void;
  onLoose: () => void;
};

/**
 * Beat 5 "Hængt op" (design system, "Revision 2026-12-03 · Ét flow"): the jerseys being saved
 * gather in an arc into one stack while the saves run, the stack fans out once they have answered
 * (the flow's one spring with overshoot), and the big number counts up to the jerseys really
 * saved. The buttons arrive with the fan; a tap on the stage jumps to the end. Every move is a
 * Reanimated timing on the UI thread.
 */
export function StageFinale({
  jerseys,
  starts,
  width,
  view,
  saved,
  tapAt,
  plan,
  timing,
  retrying,
  onSee,
  onRest,
  onRetry,
  onLoose,
}: StageFinaleProps) {
  const theme = useKitTheme();
  const style = useMemo(() => finaleStyle(theme, width), [theme, width]);
  const cards = jerseys.slice(0, FINALE_CARDS);

  // The fan waits for the saves and for the stack's rest, whichever comes later.
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);
  useEffect(() => {
    if (saved && answeredAt === null) {
      setAnsweredAt(Date.now());
    }
  }, [answeredAt, saved]);
  const fanAt = answeredAt === null ? null : Math.max(answeredAt, tapAt + plan.fanFrom);
  const [fanned, setFanned] = useState(false);
  useAt(fanned ? null : fanAt, () => setFanned(true));
  const [skipped, setSkipped] = useState(false);
  const open = fanned || skipped;

  // The big number counts up to what was saved, and on from there after a retry.
  const total = view.big?.count ?? 0;
  const [shown, setShown] = useState(0);
  const [counted, setCounted] = useState(false);
  const shownRef = useRef(0);
  shownRef.current = shown;
  /** The number the landing haptic last played for. */
  const landedRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    // The number lands on the jerseys saved: success, or error when none got up; once per number.
    const land = () => {
      setCounted(true);
      const token = landingHaptic({ saved: total, landed: landedRef.current });
      landedRef.current = total;
      if (token) {
        performHaptic(theme, token);
      }
    };
    if (skipped || timing.reduced) {
      setShown(total);
      land();
      return;
    }
    const from = shownRef.current;
    const begin = Date.now() + timing.numberAfter;
    let frame = 0;
    const step = () => {
      const value = countUp(Date.now() - begin, from, total, timing.countUp);
      setShown(value);
      if (Date.now() - begin < timing.countUp) {
        frame = requestAnimationFrame(step);
      } else {
        land();
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [open, skipped, theme, timing.countUp, timing.numberAfter, timing.reduced, total]);

  const rise = (delay: number, duration: number) =>
    timing.reduced || skipped
      ? timing.reduced && !skipped
        ? {
            animationName: { from: { opacity: 0 } },
            animationDuration: timing.fade,
            animationDelay: delay,
            animationFillMode: "backwards" as const,
          }
        : null
      : {
          animationName: {
            from: { opacity: 0, transform: [{ translateY: theme.space.md }] },
          },
          animationDuration: duration,
          animationDelay: delay,
          animationFillMode: "backwards" as const,
          animationTimingFunction: cubicBezier(...theme.motion.easing.out),
        };

  const fanIndex = new Map(view.fan.map((key, index) => [key, index]));

  return (
    <View style={{ flex: 1 }} testID="stage-finale">
      {/* At large text sizes the body runs taller than the stage: it scrolls above the buttons. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <Pressable
          style={{ flexGrow: 1 }}
          accessible={false}
          disabled={!fanned || skipped}
          onPress={() => setSkipped(true)}
          testID="stage-finale-skip"
        >
          <View style={style.stackZone}>
            {cards.map((jersey, index) => (
              <FinaleCard
                key={jersey.key}
                uri={jersey.uri}
                index={index}
                count={cards.length}
                start={starts?.[jersey.key] ?? null}
                measured={starts !== null}
                // The others in the rows' order, then the hero (the first row) on top.
                gatherAt={plan.gatherAt[index === 0 ? cards.length - 1 : index - 1] ?? 0}
                fan={open ? (fanIndex.get(jersey.key) ?? null) : null}
                fading={open && !fanIndex.has(jersey.key)}
                skipped={skipped}
                style={style}
                timing={timing}
              />
            ))}
          </View>
          {open && view.big ? (
            <Animated.View
              style={rise(timing.numberAfter, timing.numberRise)}
              accessible
              accessibilityLabel={`${total} ${view.big.caption}`}
              testID="stage-finale-number"
            >
              <Text variant="heroTitle" align="center">
                {String(shown)}
              </Text>
              <Text variant="body" color="contentSecondary" align="center">
                {view.big.caption}
              </Text>
            </Animated.View>
          ) : null}
          {counted && view.best ? (
            <Inset x="lg" y="lg">
              <Animated.View
                style={[style.best, rise(0, timing.best)]}
                accessible
                accessibilityLabel={`${view.best.heading}, ${view.best.label}`}
                testID="stage-finale-best"
              >
                <Image
                  source={{ uri: view.best.uri }}
                  contentFit="cover"
                  transition={0}
                  style={style.bestPhoto}
                />
                <View style={{ flex: 1 }}>
                  <Stack gap="xxs">
                    <Text variant="caption" color="contentSecondary">
                      {view.best.heading}
                    </Text>
                    <Text variant="heading">{view.best.label}</Text>
                  </Stack>
                </View>
              </Animated.View>
            </Inset>
          ) : null}
        </Pressable>
      </ScrollView>
      {open && view.buttons ? (
        <Animated.View style={rise(0, timing.buttons)}>
          <Inset x="lg" y="sm">
            <Stack gap="xs">
              <Button label={view.buttons.see} testID="stage-finale-see" onPress={onSee} />
              {view.buttons.rest ? (
                <Button
                  variant="secondary"
                  label={view.buttons.rest.label}
                  testID="stage-finale-rest"
                  onPress={onRest}
                />
              ) : null}
              <Inline gap="sm" wrap>
                {view.buttons.failed ? (
                  <Button
                    variant="text"
                    label={view.buttons.failed.label}
                    loading={retrying}
                    testID="stage-finale-retry"
                    onPress={onRetry}
                  />
                ) : null}
                {view.buttons.loose ? (
                  <Button
                    variant="text"
                    label={view.buttons.loose.label}
                    testID="stage-finale-loose"
                    onPress={onLoose}
                  />
                ) : null}
              </Inline>
            </Stack>
          </Inset>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * One jersey's front photo: from its row into the stack in an arc (x eases in and out, y eases
 * out, so the path bends), a small settle, then out into the fan or away. Translate, rotate,
 * scale and opacity only.
 */
function FinaleCard({
  uri,
  index,
  count,
  start,
  measured,
  gatherAt,
  fan,
  fading,
  skipped,
  style,
  timing,
}: {
  uri: string;
  index: number;
  count: number;
  start: CardStart | null;
  /** The rows have been measured (a card without a start then fades in at the stack). */
  measured: boolean;
  gatherAt: number;
  /** Its place in the fan once the stack opens; null to stay in the stack. */
  fan: number | null;
  /** The stack opened and this card is not in the fan. */
  fading: boolean;
  skipped: boolean;
  style: FinaleStyle;
  timing: FinaleTiming;
}) {
  const theme = useKitTheme();
  const out = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const inOut = useMemo(() => Easing.bezier(...theme.motion.easing.inOut), [theme]);
  const tilt = STACK_TILT[index % STACK_TILT.length] ?? 0;
  const centre = style.centre;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0);
  const started = useRef(false);

  // Gather: from the row into the stack.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the rows are measured.
  useEffect(() => {
    if (!measured || started.current) {
      return;
    }
    started.current = true;
    if (timing.reduced || !start) {
      x.set(centre.x);
      y.set(centre.y);
      rotate.set(timing.reduced ? 0 : tilt);
      opacity.set(stageFade(1, { duration: timing.fade, delay: gatherAt, easing: out }));
      return;
    }
    x.set(start.x);
    y.set(start.y);
    rotate.set(-4);
    scale.set(start.width / style.cardWidth);
    opacity.set(1);
    const move = { duration: timing.gather, easing: inOut };
    x.set(withDelay(gatherAt, withTiming(centre.x, move)));
    y.set(withDelay(gatherAt, withTiming(centre.y, { duration: timing.gather, easing: out })));
    rotate.set(withDelay(gatherAt, withTiming(tilt, move)));
    scale.set(
      withDelay(
        gatherAt,
        withSequence(
          withTiming(SETTLE_FROM, move),
          withTiming(1, { duration: timing.settle, easing: out }),
        ),
      ),
    );
  }, [measured]);

  // The fan, or away: the only spring with overshoot in the flow.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the stack opens or is skipped.
  useEffect(() => {
    if (fan === null && !fading) {
      return;
    }
    const rest = fan === null ? null : fanRest(fan, style.cardHeight, style.screenWidth);
    if (skipped || timing.reduced) {
      if (rest) {
        x.set(centre.x + rest.x);
        y.set(centre.y + rest.y);
        rotate.set(rest.rotate);
        scale.set(rest.scale);
        opacity.set(
          timing.reduced && !skipped ? stageFade(1, { duration: timing.fade, easing: out }) : 1,
        );
      } else {
        opacity.set(skipped ? 0 : stageFade(0, { duration: timing.fade, easing: out }));
      }
      return;
    }
    if (!rest) {
      opacity.set(stageFade(0, { duration: timing.fade, easing: out }));
      return;
    }
    const spring = {
      duration: timing.fan.duration,
      dampingRatio: timing.fan.dampingRatio,
    };
    x.set(withSpring(centre.x + rest.x, spring));
    y.set(withSpring(centre.y + rest.y, spring));
    rotate.set(withSpring(rest.rotate, spring));
    scale.set(withSpring(rest.scale, spring));
  }, [fan, fading, skipped]);

  const moved = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() - style.cardWidth / 2 },
      { translateY: y.get() - style.cardHeight / 2 },
      { rotate: `${rotate.get()}deg` },
      { scale: scale.get() },
    ],
  }));

  return (
    <Animated.View
      style={[style.card, moved, { zIndex: index === 0 ? count : index }]}
      testID={`stage-finale-card-${index}`}
    >
      <Image source={{ uri }} contentFit="cover" transition={0} style={style.image} />
    </Animated.View>
  );
}

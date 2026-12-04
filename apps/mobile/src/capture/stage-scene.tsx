import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { stageFade } from "@/capture/stage-fade";
import {
  type PickedFlights,
  pileRest,
  pileTickDue,
  STACK_CARDS,
  type StackFlight,
  type StageBeat,
  type StageTiming,
} from "@/capture/stageBeats";
import { useKitTheme } from "@/kit-theme";
import type { Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { Icon, Text } from "@/ui";

/** Beat 1's grid of picked photos: two rows, so the pile keeps its place under it. */
const PICKED_COLUMNS = 6;
const STACK_COLUMNS = 3;
/** A card lands from this a little bigger and settles to 1. */
const SETTLE_FROM = 1.02;
/** The picked photos lift this much before they fly. */
const LIFT_SCALE = 1.04;
/** The pile breathes between 1 and this. */
const BREATH_SCALE = 1.015;

export type StageStack = {
  key: string;
  /** The stack's photos, top card first. */
  uris: string[];
  /** The jersey's side once it is read; null while it is being read. */
  name: string | null;
  /** The read failed: "Ukendt trøje". */
  unknown: boolean;
  /** The photos Vision found no jersey for. */
  loose: boolean;
};

type StageSceneProps = {
  beat: StageBeat;
  /** The picked photos, in the order they were picked. */
  thumbs: readonly string[];
  picked: PickedFlights;
  /** The pile breathes (beats 2 and 3 until the stacks form). */
  breathing: boolean;
  /** Photos ready so far, metered: each one ticks the top card and sends it to the back. */
  ticks: number;
  /** Beat 3 once Vision has grouped the photos. */
  stacks: readonly StageStack[] | null;
  flights: readonly StackFlight[];
  timing: StageTiming;
};

type Point = { x: number; y: number };

function sceneStyle(theme: Theme) {
  const cardWidth = theme.size.rowTall * 2;
  const cardHeight = cardWidth / theme.size.tileAspect;
  return {
    cardWidth,
    cardHeight,
    gap: theme.space.sm,
    inset: theme.space.lg,
    labelHeight: theme.size.hitTarget,
    card: {
      position: "absolute" as const,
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
    tick: {
      position: "absolute" as const,
      top: theme.space.sm,
      right: theme.space.sm,
      width: theme.size.crest.md,
      aspectRatio: 1,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.surface,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    label: { position: "absolute" as const, alignItems: "center" as const },
  };
}

type Layout = ReturnType<typeof layoutFor>;

/** Where everything sits for a stage `width` × `height`; one fixed card size, scaled. */
export function layoutFor(theme: Theme, width: number, height: number, stackCount: number) {
  const style = sceneStyle(theme);
  const { cardWidth, cardHeight, gap, inset, labelHeight } = style;
  const inner = width - inset * 2;

  const cell = (inner - gap * (PICKED_COLUMNS - 1)) / PICKED_COLUMNS;
  const gridScale = cell / cardWidth;
  const cellHeight = cardHeight * gridScale;
  const gridHeight = cellHeight * 2 + gap;
  const pile: Point = { x: width / 2, y: gridHeight + gap * 2 + cardHeight / 2 };
  const gridSlot = (index: number): Point => ({
    x: inset + (index % PICKED_COLUMNS) * (cell + gap) + cell / 2,
    y: Math.floor(index / PICKED_COLUMNS) * (cellHeight + gap) + cellHeight / 2,
  });

  const rows = Math.max(1, Math.ceil(stackCount / STACK_COLUMNS));
  const stackCell = (inner - gap * (STACK_COLUMNS - 1)) / STACK_COLUMNS;
  const fits = (height - gap * rows) / rows - labelHeight;
  const stackScale = Math.max(0.2, Math.min((stackCell * 0.8) / cardWidth, fits / cardHeight));
  const stackHeight = cardHeight * stackScale + labelHeight + gap;
  const stackSlot = (index: number): Point => ({
    x: inset + (index % STACK_COLUMNS) * (stackCell + gap) + stackCell / 2,
    y: Math.floor(index / STACK_COLUMNS) * stackHeight + (cardHeight * stackScale) / 2,
  });

  return { style, pile, gridScale, gridSlot, stackScale, stackSlot, stackCell };
}

/**
 * The add flow's stage for beats 1–3 (design system, "Revision 2026-12-03 · Ét flow"): the picked
 * photos fly onto one pile, the pile breathes while each photo gets its tick, then the photos fly
 * from the pile into one stack per jersey. Every move is a Reanimated timing on the UI thread;
 * the screen only tells it which beat it is in.
 */
export function StageScene({
  beat,
  thumbs,
  picked,
  breathing,
  ticks,
  stacks,
  flights,
  timing,
}: StageSceneProps) {
  const theme = useKitTheme();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const cards = thumbs.slice(0, picked.cards);
  const stackCount = stacks?.length ?? 0;
  const layout = useMemo(
    () => (size ? layoutFor(theme, size.width, size.height, stackCount) : null),
    [size, stackCount, theme],
  );

  return (
    <View
      style={{ flex: 1 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => {
        const measured = event.nativeEvent.layout;
        setSize((current) =>
          current && current.width === measured.width && current.height === measured.height
            ? current
            : measured,
        );
      }}
    >
      {layout ? (
        <>
          <Pile
            cards={cards}
            picked={picked}
            layout={layout}
            breathing={breathing}
            ticks={ticks}
            flights={beat === "stacks" ? flights : null}
            timing={timing}
          />
          {beat === "stacks" && stacks
            ? stacks.map((stack, index) => (
                <Stack
                  key={stack.key}
                  stack={stack}
                  slot={layout.stackSlot(index)}
                  layout={layout}
                  flights={flights.filter((flight) => flight.stack === index)}
                  timing={timing}
                />
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

function Pile({
  cards,
  picked,
  layout,
  breathing,
  ticks,
  flights,
  timing,
}: {
  cards: readonly string[];
  picked: PickedFlights;
  layout: Layout;
  breathing: boolean;
  ticks: number;
  flights: readonly StackFlight[] | null;
  timing: StageTiming;
}) {
  const theme = useKitTheme();
  const count = cards.length;
  /** How many times the top card has gone to the back. */
  const [cycled, setCycled] = useState(0);
  const [ticking, setTicking] = useState(false);
  // One tick at a time; a burst of ready photos waits its turn, the counter does not.
  // Under reduce motion the pile stands still: only the number changes.
  const tickDue = pileTickDue({ ticks, cycled, ticking, cards: count, reduced: timing.reduced });
  useEffect(() => {
    if (tickDue) {
      setTicking(true);
    }
  }, [tickDue]);

  const top = count > 0 ? (((count - 1 - cycled) % count) + count) % count : -1;
  // Top card first: the k-th from the top leaves with the k-th flight to a stack.
  const fromTop = (index: number) => (((top - index) % count) + count) % count;
  const lastFlight = flights?.[flights.length - 1]?.flyAt ?? 0;

  const breath = breathing && !timing.reduced;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: layout.pile.x,
        top: layout.pile.y,
        ...(breath
          ? {
              animationName: {
                "0%": { transform: [{ scale: 1 }] },
                "50%": { transform: [{ scale: BREATH_SCALE }] },
                "100%": { transform: [{ scale: 1 }] },
              },
              animationDuration: timing.cycle,
              animationIterationCount: "infinite",
              animationTimingFunction: cubicBezier(...theme.motion.easing.inOut),
            }
          : null),
      }}
    >
      {cards.map((uri, index) => (
        <PileCard
          key={uri}
          uri={uri}
          index={index}
          zIndex={(index + cycled) % count}
          from={layout.gridSlot(index)}
          pile={layout.pile}
          gridScale={layout.gridScale}
          flyAt={picked.flyAt[index] ?? 0}
          ticked={cycled > 0 && fromTop(index) >= count - Math.min(cycled, count)}
          ticking={ticking && index === top}
          onCycled={() => {
            setCycled((current) => current + 1);
            setTicking(false);
          }}
          leaveAt={flights ? (flights[fromTop(index)]?.flyAt ?? lastFlight) : null}
          style={layout.style}
          timing={timing}
        />
      ))}
    </Animated.View>
  );
}

function PileCard({
  uri,
  index,
  zIndex,
  from,
  pile,
  gridScale,
  flyAt,
  ticked,
  ticking,
  onCycled,
  leaveAt,
  style,
  timing,
}: {
  uri: string;
  index: number;
  zIndex: number;
  from: Point;
  pile: Point;
  gridScale: number;
  flyAt: number;
  ticked: boolean;
  ticking: boolean;
  onCycled: () => void;
  leaveAt: number | null;
  style: Layout["style"];
  timing: StageTiming;
}) {
  const theme = useKitTheme();
  const out = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const inOut = useMemo(() => Easing.bezier(...theme.motion.easing.inOut), [theme]);
  const rest = pileRest(index, { reduced: timing.reduced });
  // Starts where the photo sat in the picked grid, measured from the pile's centre.
  const [start] = useState(() => ({ x: from.x - pile.x, y: from.y - pile.y }));
  const x = useSharedValue(timing.reduced ? rest.x : start.x);
  const y = useSharedValue(timing.reduced ? rest.y : start.y);
  const scale = useSharedValue(timing.reduced ? 1 : gridScale);
  const rotate = useSharedValue(timing.reduced ? rest.rotate : 0);
  const opacity = useSharedValue(timing.reduced ? 0 : 1);
  const tick = useSharedValue(ticked ? 1 : 0);

  // Beat 1: lift, then a soft arc onto the pile (x eases in and out, y eases out, so the path
  // bends), and a small settle on landing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the card is laid out.
  useEffect(() => {
    if (timing.reduced) {
      opacity.set(stageFade(1, { duration: timing.fade, delay: flyAt, easing: out }));
      return;
    }
    const fly = { duration: timing.fly, easing: inOut };
    x.set(withDelay(flyAt, withTiming(rest.x, fly)));
    y.set(
      withSequence(
        withTiming(start.y - theme.space.xs, { duration: timing.lift, easing: out }),
        withDelay(flyAt - timing.lift, withTiming(rest.y, { duration: timing.fly, easing: out })),
      ),
    );
    rotate.set(withDelay(flyAt, withTiming(rest.rotate, fly)));
    scale.set(
      withSequence(
        withTiming(gridScale * LIFT_SCALE, { duration: timing.lift, easing: out }),
        withDelay(flyAt - timing.lift, withTiming(SETTLE_FROM, fly)),
        withTiming(1, { duration: timing.settle, easing: out }),
      ),
    );
  }, []);

  // Beat 2: the top card gets its tick, slides out and goes to the back of the pile.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a tick starts only when `ticking` turns on.
  useEffect(() => {
    if (!ticking) {
      return;
    }
    const half = { duration: timing.fly / 2 + timing.settle / 2, easing: inOut };
    tick.set(withTiming(1, { duration: timing.tick, easing: out }));
    x.set(
      withSequence(
        withDelay(timing.tick, withTiming(rest.x + style.cardWidth * 0.6, half)),
        withTiming(rest.x + style.cardWidth * 0.6, { duration: 0 }, (finished) => {
          if (finished) {
            scheduleOnRN(onCycled);
          }
        }),
        withTiming(rest.x, half),
      ),
    );
  }, [ticking]);

  useEffect(() => {
    if (ticked && !ticking) {
      tick.set(timing.reduced ? 1 : withTiming(1, { duration: timing.tick, easing: out }));
    }
  }, [out, tick, ticked, ticking, timing.reduced, timing.tick]);

  // Beat 3: the card leaves the pile when its photo flies to a stack.
  useEffect(() => {
    if (leaveAt === null) {
      return;
    }
    opacity.set(stageFade(0, { duration: timing.fade, delay: leaveAt, easing: out }));
  }, [leaveAt, opacity, out, timing.fade]);

  const moved = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${rotate.get()}deg` },
      { scale: scale.get() },
    ],
  }));
  const tickStyle = useAnimatedStyle(() => ({
    opacity: tick.get(),
    transform: [{ scale: 0.9 + 0.1 * tick.get() }],
  }));

  return (
    <Animated.View
      style={[
        style.card,
        { left: -style.cardWidth / 2, top: -style.cardHeight / 2, zIndex },
        moved,
      ]}
    >
      <Image source={{ uri }} style={style.image} contentFit="cover" />
      <Animated.View style={[style.tick, tickStyle]}>
        <Icon name="checkmark" size="sm" />
      </Animated.View>
    </Animated.View>
  );
}

function Stack({
  stack,
  slot,
  layout,
  flights,
  timing,
}: {
  stack: StageStack;
  slot: Point;
  layout: Layout;
  flights: readonly StackFlight[];
  timing: StageTiming;
}) {
  const theme = useKitTheme();
  const { style, stackScale, stackCell } = layout;
  const lastLanding = (flights[flights.length - 1]?.flyAt ?? 0) + timing.fly;
  const label = stack.loose
    ? copy.capture.common.photosWithoutJersey(stack.uris.length)
    : stack.unknown
      ? copy.capture.sorting.unknownJersey
      : stack.name;

  return (
    <>
      {stack.uris.slice(0, STACK_CARDS).map((uri, photo) => {
        const flight = flights.find((entry) => entry.photo === photo);
        return (
          <StackCard
            key={uri}
            uri={uri}
            photo={photo}
            slot={slot}
            pile={layout.pile}
            scale={stackScale}
            flyAt={flight?.flyAt ?? 0}
            style={style}
            timing={timing}
          />
        );
      })}
      <View
        style={{
          ...style.label,
          left: slot.x - stackCell / 2,
          width: stackCell,
          top: slot.y + (style.cardHeight * stackScale) / 2 + style.gap,
          minHeight: style.labelHeight,
        }}
      >
        {label ? (
          <Animated.View
            key={label}
            entering={FadeIn.delay(stack.name === null ? lastLanding : 0)
              .duration(timing.fade)
              .easing(Easing.bezier(...theme.motion.easing.out))
              .reduceMotion(ReduceMotion.Never)}
          >
            <Text variant="headingSm" align="center" numberOfLines={2}>
              {label}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </>
  );
}

function StackCard({
  uri,
  photo,
  slot,
  pile,
  scale: to,
  flyAt,
  style,
  timing,
}: {
  uri: string;
  photo: number;
  slot: Point;
  pile: Point;
  scale: number;
  flyAt: number;
  style: Layout["style"];
  timing: StageTiming;
}) {
  const theme = useKitTheme();
  const out = useMemo(() => Easing.bezier(...theme.motion.easing.out), [theme]);
  const inOut = useMemo(() => Easing.bezier(...theme.motion.easing.inOut), [theme]);
  const rest = pileRest(photo + 1, { reduced: timing.reduced });
  const [start] = useState(() => ({ x: pile.x - slot.x, y: pile.y - slot.y }));
  const x = useSharedValue(timing.reduced ? rest.x : start.x);
  const y = useSharedValue(timing.reduced ? rest.y : start.y);
  const scale = useSharedValue(timing.reduced ? to : 1);
  const opacity = useSharedValue(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the stack forms.
  useEffect(() => {
    if (timing.reduced) {
      opacity.set(stageFade(1, { duration: timing.fade, easing: out }));
      return;
    }
    const fly = { duration: timing.fly, easing: inOut };
    opacity.set(withDelay(flyAt, withTiming(1, { duration: 0 })));
    x.set(withDelay(flyAt, withTiming(rest.x, fly)));
    y.set(withDelay(flyAt, withTiming(rest.y, { duration: timing.fly, easing: out })));
    scale.set(
      withSequence(
        withDelay(flyAt, withTiming(to * SETTLE_FROM, fly)),
        withTiming(to, { duration: timing.settle, easing: out }),
      ),
    );
  }, []);

  const moved = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${rest.rotate}deg` },
      { scale: scale.get() },
    ],
  }));

  return (
    <Animated.View
      style={[
        style.card,
        {
          left: slot.x - style.cardWidth / 2,
          top: slot.y - style.cardHeight / 2,
          zIndex: STACK_CARDS - photo,
        },
        moved,
      ]}
    >
      <Image source={{ uri }} style={style.image} contentFit="cover" />
    </Animated.View>
  );
}

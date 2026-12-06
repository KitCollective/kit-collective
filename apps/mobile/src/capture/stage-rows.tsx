import type { JerseyCondition, JerseySize } from "@kit/domain";
import type { ComponentRef } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type LayoutRectangle, ScrollView, View } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { stageFade } from "@/capture/stage-fade";
import { StagePhoto } from "@/capture/stage-photo";
import {
  type StageRow,
  type StageRowAction,
  type StageRowPick,
  type StageRowsView,
  suggestionHaptic,
  suggestionPicks,
} from "@/capture/stage-rows-model";
import type { StageTiming } from "@/capture/stageBeats";
import { useMarks } from "@/catalog/use-mark";
import { JerseyConditionScale } from "@/jersey-detail/jersey-condition-scale";
import { useKitTheme } from "@/kit-theme";
import type { Theme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { Button, Crest, Inline, Stack, Text } from "@/ui";
import { SizeSegment } from "@/ui/size-segment";

/** A mounted View, as a ref holds it. */
type ViewNode = ComponentRef<typeof View>;

type Point = { x: number; y: number };

/** Where beat 3 left a stack: its centre in the stage and how big its top card was drawn. */
export type StackOrigin = { slot: Point; width: number };

type StageRowsProps = {
  view: StageRowsView;
  /**
   * The stacks the rows grow from, in the rows' order; the loose photos' stack last. A row grouped
   * after beat 3 has no stack (null) and fades in below the rows already shown.
   */
  origins: readonly (StackOrigin | null)[];
  /** When each row starts its move, from `rowFlights`. */
  startAt: readonly number[];
  timing: StageTiming;
  onSuggestion: (key: string, pick: StageRowPick) => void;
  onAction: (key: string, action: Exclude<StageRowAction, "details">) => void;
  onSize: (key: string, size: JerseySize) => void;
  onCondition: (key: string, condition: JerseyCondition) => void;
  onLoose: () => void;
  onRetryUpload: () => void;
  /**
   * Beat 5 has started: every row lets go, bottom row first (`at`, ms per row in the list's
   * order, loose and failed rows last), and the photos of the jerseys being hung (`hidden`) give
   * way at once to the finale's cards.
   */
  letGo?: { at: readonly number[]; duration: number; hidden: ReadonlySet<string> } | null;
  /** Each jersey row's front photo, so the finale can start its cards where they stand. */
  photoRef?: (key: string, node: ViewNode | null) => void;
};

function rowsStyle(theme: Theme) {
  const photoWidth = theme.size.avatar.md;
  const photo = {
    position: "absolute" as const,
    top: 0,
    width: photoWidth,
    aspectRatio: theme.size.tileAspect,
    borderRadius: theme.radius.sm,
    borderWidth: theme.space.xxs,
    borderColor: theme.color.surface,
    backgroundColor: theme.color.fillSecondary,
    ...theme.elevation.selected,
  };
  return {
    photoWidth,
    row: {
      gap: theme.space.sm,
      paddingVertical: theme.space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    line: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.lg },
    /** Room for two photos, the back one peeking out to the right. */
    photos: {
      width: photoWidth + theme.space.xl,
      // Photos only, no text: its shape comes from the two photos it holds.
      aspectRatio:
        (photoWidth + theme.space.xl) / (photoWidth / theme.size.tileAspect + theme.space.sm),
    },
    front: { ...photo, left: 0, transform: [{ rotate: "-4deg" }] },
    back: { ...photo, left: theme.space.lg, top: theme.space.sm, transform: [{ rotate: "6deg" }] },
    image: { flex: 1, width: "100%" as const, borderRadius: theme.radius.xs },
    crest: { width: theme.size.crest.md },
    /** Where the crest will be while Vision reads the jersey. */
    crestSlot: {
      width: theme.size.crest.md,
      aspectRatio: 1,
      borderRadius: theme.radius.pill,
      borderWidth: 1.5,
      borderStyle: "dashed" as const,
      borderColor: theme.color.contentDisabled,
    },
    text: { flex: 1, gap: theme.space.xxs },
    /** Suggestions and editors sit under the text, past the photos and the crest. */
    under: { paddingLeft: photoWidth + theme.space.xl + theme.space.lg },
  };
}

type RowsStyle = ReturnType<typeof rowsStyle>;

/**
 * Beat 4 "Læser" (design system, "Revision 2026-12-03 · Ét flow"): each stack moves into its row
 * where it stands, and the row resolves in place as its read lands, crest from 0.9 with no
 * overshoot. A doubtful row shows its suggestions under it, and the list makes room with a layout
 * transition. Under the jerseys sit the loose photos and the photos that did not upload.
 */
export function StageRows({
  view,
  origins,
  startAt,
  timing,
  onSuggestion,
  onAction,
  onSize,
  onCondition,
  onLoose,
  onRetryUpload,
  letGo = null,
  photoRef,
}: StageRowsProps) {
  const theme = useKitTheme();
  const style = rowsStyle(theme);
  const mark = useMarks();
  const [editing, setEditing] = useState<string | null>(null);
  // Rows under a growing row glide down; never an animated size.
  const rowsMove = useMemo(
    () =>
      timing.reduced
        ? undefined
        : LinearTransition.duration(theme.motion.duration.base).easing(
            Easing.bezier(...theme.motion.easing.out),
          ),
    [theme.motion.duration.base, theme.motion.easing.out, timing.reduced],
  );
  const lastStart = startAt[startAt.length - 1] ?? 0;
  // Beat 5: the row's words fade where they stand; nothing moves.
  const goes = (index: number) =>
    letGo
      ? {
          animationName: { to: { opacity: 0 } },
          animationDuration: letGo.duration,
          animationDelay: letGo.at[index] ?? 0,
          animationFillMode: "forwards" as const,
          animationTimingFunction: cubicBezier(...theme.motion.easing.out),
        }
      : null;
  const looseIndex = view.rows.length;
  const failedIndex = looseIndex + (view.loose ? 1 : 0);

  return (
    <ScrollView
      pointerEvents={letGo ? "none" : "auto"}
      testID="stage-rows"
      contentContainerStyle={{ paddingHorizontal: theme.space.lg, paddingBottom: theme.space.lg }}
    >
      {view.rows.map((row, index) => (
        <Animated.View key={row.key} layout={rowsMove} style={goes(index)}>
          <JerseyRow
            row={row}
            hidden={letGo?.hidden.has(row.key) ?? false}
            photoRef={(node) => photoRef?.(row.key, node)}
            testID={`stage-row-${index}`}
            origin={origins[index] ?? null}
            startAt={startAt[index] ?? 0}
            timing={timing}
            style={style}
            crestMark={mark(row.crest?.path ?? null)}
            editing={editing === row.key}
            onSuggestion={(pick) => onSuggestion(row.key, pick)}
            onAction={(action) =>
              action === "details"
                ? setEditing((current) => (current === row.key ? null : row.key))
                : onAction(row.key, action)
            }
            onSize={(size) => onSize(row.key, size)}
            onCondition={(condition) => onCondition(row.key, condition)}
          />
        </Animated.View>
      ))}
      {view.loose ? (
        <Animated.View layout={rowsMove} style={goes(looseIndex)}>
          <PhotosRow
            testID="stage-row-loose"
            uris={view.loose.uris}
            title={view.loose.title}
            caption={view.loose.caption}
            pill={copy.capture.overview.sort}
            onPress={onLoose}
            origin={origins[view.rows.length] ?? null}
            startAt={lastStart}
            timing={timing}
            style={style}
          />
        </Animated.View>
      ) : null}
      {view.failed ? (
        <Animated.View layout={rowsMove} style={goes(failedIndex)}>
          <PhotosRow
            testID="stage-row-upload-failed"
            uris={view.failed.uris}
            title={view.failed.title}
            caption={view.failed.caption}
            pill={view.failed.pill}
            onPress={onRetryUpload}
            origin={null}
            startAt={lastStart}
            timing={timing}
            style={style}
          />
        </Animated.View>
      ) : null}
    </ScrollView>
  );
}

/**
 * The row's photos, moving from where their stack stood to where the row holds them: translate
 * and scale only, one move with `easing.inOut`. Reduce motion fades them in place.
 */
function RowPhotos({
  uris,
  origin,
  startAt,
  rowY,
  timing,
  style,
  hidden = false,
  frontRef,
}: {
  /** The finale's card has taken this photo's place. */
  hidden?: boolean;
  frontRef?: (node: ViewNode | null) => void;
  uris: readonly string[];
  origin: StackOrigin | null;
  startAt: number;
  /** The row's top inside the list, once laid out. */
  rowY: number | null;
  timing: StageTiming;
  style: RowsStyle;
}) {
  const theme = useKitTheme();
  const [block, setBlock] = useState<LayoutRectangle | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || rowY === null || block === null) {
      return;
    }
    started.current = true;
    const out = Easing.bezier(...theme.motion.easing.out);
    if (timing.reduced || !origin) {
      opacity.set(stageFade(1, { duration: timing.fade, delay: startAt, easing: out }));
      return;
    }
    // From the stack's centre to the block's centre, in the list's frame (which is the stage's).
    const centre = {
      x: theme.space.lg + block.x + block.width / 2,
      y: rowY + block.y + block.height / 2,
    };
    x.set(origin.slot.x - centre.x);
    y.set(origin.slot.y - centre.y);
    scale.set(origin.width / style.photoWidth);
    opacity.set(1);
    const move = { duration: timing.fly, easing: Easing.bezier(...theme.motion.easing.inOut) };
    x.set(withDelay(startAt, withTiming(0, move)));
    y.set(withDelay(startAt, withTiming(0, move)));
    scale.set(withDelay(startAt, withTiming(1, move)));
  }, [block, opacity, origin, rowY, scale, startAt, style.photoWidth, theme, timing, x, y]);

  useEffect(() => {
    if (hidden) {
      opacity.set(0);
    }
  }, [hidden, opacity]);

  const moved = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));
  const [front, back] = uris;

  return (
    <Animated.View
      style={[style.photos, moved, { zIndex: 1 }]}
      onLayout={(event) => {
        const measured = event.nativeEvent.layout;
        setBlock((current) => current ?? measured);
      }}
    >
      {back ? (
        <View style={style.back}>
          <StagePhoto uri={back} style={style.image} />
        </View>
      ) : null}
      {front ? (
        <View ref={frontRef} style={style.front}>
          <StagePhoto uri={front} style={style.image} />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The row's words arrive as its photos land; a change later (a read) fades in where it stands. */
function useArrival(startAt: number, timing: StageTiming) {
  const theme = useKitTheme();
  return timing.reduced
    ? null
    : {
        animationName: { from: { opacity: 0 } },
        animationDuration: timing.fade,
        animationDelay: startAt + Math.round(timing.fly / 2),
        animationFillMode: "backwards" as const,
        animationTimingFunction: cubicBezier(...theme.motion.easing.out),
      };
}

function JerseyRow({
  row,
  hidden,
  photoRef,
  testID,
  origin,
  startAt,
  timing,
  style,
  crestMark,
  editing,
  onSuggestion,
  onAction,
  onSize,
  onCondition,
}: {
  row: StageRow;
  hidden: boolean;
  photoRef: (node: ViewNode | null) => void;
  testID: string;
  origin: StackOrigin | null;
  startAt: number;
  timing: StageTiming;
  style: RowsStyle;
  crestMark: { uri: string | null; headers?: Record<string, string> };
  editing: boolean;
  onSuggestion: (pick: StageRowPick) => void;
  onAction: (action: StageRowAction) => void;
  onSize: (size: JerseySize) => void;
  onCondition: (condition: JerseyCondition) => void;
}) {
  const theme = useKitTheme();
  const [rowY, setRowY] = useState<number | null>(null);
  const arrival = useArrival(startAt, timing);
  const out = cubicBezier(...theme.motion.easing.out);
  const reading = row.state === "reading";
  // The crest fades in from 0.9 where it stands (200 ms, `easing.out`, no overshoot).
  const resolve = timing.reduced
    ? null
    : {
        animationName: { from: { opacity: 0, transform: [{ scale: 0.9 }] } },
        animationDuration: timing.tick,
        animationTimingFunction: out,
      };
  const landText = timing.reduced
    ? null
    : {
        animationName: { from: { opacity: 0 } },
        animationDuration: timing.fade,
        animationTimingFunction: out,
      };
  const enter = timing.reduced
    ? undefined
    : FadeIn.duration(timing.fade)
        .delay(theme.motion.duration.quick)
        .easing(Easing.bezier(...theme.motion.easing.out));
  const actionLabel = row.action ? actionLabelFor(row.action, editing) : null;

  return (
    <View
      testID={testID}
      style={style.row}
      onLayout={(event) => {
        const top = event.nativeEvent.layout.y;
        setRowY((current) => current ?? top);
      }}
    >
      <View style={style.line}>
        <RowPhotos
          uris={row.photoUris}
          hidden={hidden}
          frontRef={photoRef}
          origin={origin}
          startAt={startAt}
          rowY={rowY === null ? null : rowY + theme.space.md}
          timing={timing}
          style={style}
        />
        <Animated.View style={[style.crest, arrival]}>
          {row.crest ? (
            <Animated.View key={row.crest.name} style={resolve}>
              <Crest
                uri={crestMark.uri}
                headers={crestMark.headers}
                name={row.crest.name}
                size="md"
              />
            </Animated.View>
          ) : (
            <View style={style.crestSlot} testID={reading ? `${testID}-reading` : undefined} />
          )}
        </Animated.View>
        <Animated.View
          style={[style.text, arrival]}
          accessible
          accessibilityLabel={[row.title, row.season, row.meta].filter(Boolean).join(", ")}
        >
          <Animated.View key={`${row.state}:${row.title}`} style={reading ? null : landText}>
            <Text
              variant="heading"
              color={reading ? "contentSecondary" : "contentPrimary"}
              numberOfLines={2}
            >
              {row.title}
            </Text>
            <Text variant="caption" color="contentSecondary" numberOfLines={1}>
              {row.meta}
            </Text>
          </Animated.View>
        </Animated.View>
        {row.season ? (
          <Animated.View key={row.season} style={landText}>
            <Text variant="seasonMd">{row.season}</Text>
          </Animated.View>
        ) : null}
      </View>
      {row.suggestions || actionLabel ? (
        <Animated.View key={`${row.state}-under`} entering={enter} style={style.under}>
          <Inline gap="sm" wrap>
            {suggestionPicks(row.suggestions).map((pick) => (
              <Button
                key={pick.option.id}
                size="compact"
                label={pick.option.short}
                spokenName={pick.option.label}
                testID={`${testID}-suggestion-${pick.option.id}`}
                haptic={suggestionHaptic(pick) ?? undefined}
                onPress={() => onSuggestion(pick)}
              />
            ))}
            {row.action && actionLabel ? (
              <Button
                size="compact"
                label={actionLabel}
                trailingIcon={row.action === "details" ? undefined : "chevron-forward"}
                testID={`${testID}-action`}
                onPress={() => row.action && onAction(row.action)}
              />
            ) : null}
          </Inline>
        </Animated.View>
      ) : null}
      {editing && row.action === "details" ? (
        <Animated.View entering={enter} style={style.under}>
          <Stack gap="md">
            <SizeSegment
              label={copy.capture.details.size}
              testIDPrefix={`${testID}-size`}
              value={row.size}
              onChange={onSize}
            />
            <JerseyConditionScale
              testID={`${testID}-condition`}
              value={row.condition}
              onChange={onCondition}
            />
          </Stack>
        </Animated.View>
      ) : null}
    </View>
  );
}

function actionLabelFor(action: StageRowAction, editing: boolean): string | null {
  switch (action) {
    case "side":
      return copy.capture.sorting.chooseSide;
    case "season":
      return copy.capture.rows.otherSeason;
    case "details":
      return editing ? null : copy.capture.rows.sizeAndCondition;
    case "piles":
      return copy.capture.bulk.pill.piles;
  }
}

/** The loose photos or the photos that did not upload: a pile of thumbs, two lines, one pill. */
function PhotosRow({
  testID,
  uris,
  title,
  caption,
  pill,
  onPress,
  origin,
  startAt,
  timing,
  style,
}: {
  testID: string;
  uris: readonly string[];
  title: string;
  caption: string;
  pill: string;
  onPress: () => void;
  origin: StackOrigin | null;
  startAt: number;
  timing: StageTiming;
  style: RowsStyle;
}) {
  const theme = useKitTheme();
  const [rowY, setRowY] = useState<number | null>(null);
  const arrival = useArrival(startAt, timing);
  return (
    <View
      testID={testID}
      style={[style.row, { borderBottomWidth: 0 }]}
      onLayout={(event) => {
        const top = event.nativeEvent.layout.y;
        setRowY((current) => current ?? top);
      }}
    >
      <View style={style.line}>
        <RowPhotos
          uris={uris}
          origin={origin}
          startAt={startAt}
          rowY={rowY === null ? null : rowY + theme.space.md}
          timing={timing}
          style={style}
        />
        <Animated.View style={[style.text, arrival]}>
          <Text variant="heading">{title}</Text>
          <Text variant="caption" color="contentSecondary">
            {caption}
          </Text>
        </Animated.View>
      </View>
      <Animated.View style={[style.under, arrival]}>
        <Inline gap="sm" wrap>
          <Button size="compact" label={pill} testID={`${testID}-action`} onPress={onPress} />
        </Inline>
      </Animated.View>
    </View>
  );
}

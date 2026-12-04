import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { rubberband } from "@/components/gesture-physics";
import { useKitTheme } from "@/kit-theme";
import { PlaceHome } from "./place-homes";
import {
  PLACE_HREFS,
  PLACE_ORDER,
  PLACE_PAN_ACTIVE_X,
  PLACE_PAN_FAIL_Y,
  type PlaceId,
  type PlaceTapTransition,
  placeAtIndex,
  placeIndex,
  placePagerHoldUntilAfterBlur,
  placePagerSnapIndex,
  placeSwipeLockYields,
  placeTapLandingIndex,
  placeTapPageFrame,
  placeTapTransition,
} from "./place-swipe";
import { usePlaceSwipe } from "./place-swipe-context";

type PlacePagerProps = {
  hostedPlace: PlaceId;
  focused: boolean;
  /** False with reduced motion: no finger travel, a tap cross-fades. */
  swipeEnabled: boolean;
};

/**
 * One finger-followed row per place tab. Not PagerView: v8 hosts a SwiftUI
 * UICollectionView that only `setupView`s in `didMoveToWindow`, so NativeTabs
 * attach remounts the pager and iOS applies automatic content insets (hop
 * down, then back). A Reanimated row is already in Yoga before the tab
 * attaches.
 *
 * All five homes stay mounted: rebuilding the row snaps it to the host page.
 * On blur the row stays on the swiped page until `PLACE_PAGER_HOLD_AFTER_BLUR_MS`,
 * then parks on the host page off-screen.
 *
 * A tab tap (Tab bar revision 2026-12-03, rule 4) reaches the focused pager
 * through `driveTap`: the row slides like a swipe, or cross-fades with reduced
 * motion, then navigates exactly as a swipe does.
 */
export function PlacePager({ hostedPlace, focused, swipeEnabled }: PlacePagerProps) {
  const router = useRouter();
  const theme = useKitTheme();
  const snapSpring = useMemo(
    () => ({ ...theme.motion.spring.settle, overshootClamping: true }),
    [theme],
  );
  const { width: windowWidth } = useWindowDimensions();
  const hostedIndex = placeIndex(hostedPlace);
  const { registerTapDriver, lockOwner, lockAtStart, lockAtEnd, setPagerPan } = usePlaceSwipe();
  const holdUntilRef = useRef<number | null>(null);
  const pageWidth = useSharedValue(windowWidth);
  const translateX = useSharedValue(-hostedIndex * windowWidth);
  const dragStartX = useSharedValue(-hostedIndex * windowWidth);
  const touchStartX = useSharedValue(0);
  const touchStartY = useSharedValue(0);
  /** Finger travel already spent on sideways content when the pan took over. */
  const takeOverX = useSharedValue(0);
  const tap = useSharedValue<PlaceTapTransition | null>(null);
  const tapProgress = useSharedValue(0);

  const now = Date.now();
  holdUntilRef.current = placePagerHoldUntilAfterBlur(focused, holdUntilRef.current, now);

  const commitPlace = useCallback(
    (nextIndex: number) => {
      const nextPlace = placeAtIndex(nextIndex);
      if (!nextPlace || nextPlace === hostedPlace) {
        return;
      }
      router.navigate(PLACE_HREFS[nextPlace]);
    },
    [hostedPlace, router],
  );

  const slideTo = useCallback(
    (place: PlaceId) => {
      const width = pageWidth.get();
      const from = Math.round(-translateX.get() / width);
      const to = placeIndex(place);
      const transition = placeTapTransition(from, to, !swipeEnabled);
      const landing = placeTapLandingIndex(transition);
      if (!transition || landing === null) {
        // Nothing to slide (the row is not on a page): never swallow the tap.
        commitPlace(to);
        return;
      }
      tap.set(transition);
      tapProgress.set(0);
      const settle = (finished?: boolean) => {
        "worklet";
        if (finished) {
          scheduleOnRN(commitPlace, to);
        }
      };
      if (transition.mode === "fade") {
        tapProgress.set(
          withTiming(
            1,
            {
              duration: theme.motion.duration.base,
              easing: Easing.bezier(...theme.motion.easing.out),
              // The fade is the reduced-motion alternative itself; Reanimated
              // would otherwise skip it when the system asks for less motion.
              reduceMotion: ReduceMotion.Never,
            },
            settle,
          ),
        );
        return;
      }
      translateX.set(withSpring(-landing * width, snapSpring, settle));
    },
    [commitPlace, pageWidth, snapSpring, swipeEnabled, tap, tapProgress, theme, translateX],
  );

  useEffect(() => {
    if (!focused) {
      return;
    }
    return registerTapDriver(hostedPlace, slideTo);
  }, [focused, hostedPlace, registerTapDriver, slideTo]);

  useEffect(() => {
    pageWidth.set(windowWidth);
    if (focused) {
      tap.set(null);
      translateX.set(-hostedIndex * windowWidth);
    }
  }, [focused, hostedIndex, pageWidth, tap, translateX, windowWidth]);

  useEffect(() => {
    if (focused) {
      return;
    }
    const delay = Math.max(0, (holdUntilRef.current ?? 0) - Date.now());
    const timer = setTimeout(() => {
      tap.set(null);
      translateX.set(-hostedIndex * pageWidth.get());
    }, delay);
    return () => clearTimeout(timer);
  }, [focused, hostedIndex, pageWidth, tap, translateX]);

  const pan = useMemo(() => {
    return Gesture.Pan()
      .enabled(focused && swipeEnabled)
      .manualActivation(true)
      .onTouchesDown((event, state) => {
        if (tap.get() !== null) {
          // A tap is already sliding the row; it navigates on settle.
          state.fail();
          return;
        }
        const touch = event.allTouches[0];
        touchStartX.set(touch?.absoluteX ?? 0);
        touchStartY.set(touch?.absoluteY ?? 0);
      })
      .onTouchesMove((event, state) => {
        const touch = event.allTouches[0];
        if (!touch) {
          return;
        }
        const dx = touch.absoluteX - touchStartX.get();
        const dy = touch.absoluteY - touchStartY.get();
        if (Math.abs(dx) < PLACE_PAN_ACTIVE_X && Math.abs(dy) < PLACE_PAN_FAIL_Y) {
          return;
        }
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > PLACE_PAN_FAIL_Y) {
          state.fail();
          return;
        }
        if (Math.abs(dx) < PLACE_PAN_ACTIVE_X) {
          return;
        }
        // Sideways content keeps the finger until its edge; keep waiting, do not fail.
        if (!placeSwipeLockYields(dx, lockOwner.get() !== 0, lockAtStart.get(), lockAtEnd.get())) {
          return;
        }
        state.activate();
      })
      .onBegin(() => {
        dragStartX.set(translateX.get());
      })
      .onStart((event) => {
        // On sideways content the row starts from where the content let go, not from the touch.
        takeOverX.set(lockOwner.get() !== 0 ? event.translationX : 0);
      })
      .onUpdate((event) => {
        const width = pageWidth.get();
        const min = -(PLACE_ORDER.length - 1) * width;
        const next = dragStartX.get() + event.translationX - takeOverX.get();
        if (next > 0) {
          translateX.set(rubberband(next, width));
          return;
        }
        if (next < min) {
          translateX.set(min + rubberband(next - min, width));
          return;
        }
        translateX.set(next);
      })
      .onEnd((event) => {
        const width = pageWidth.get();
        const startIndex = Math.round(-dragStartX.get() / width);
        const nextIndex = placePagerSnapIndex(
          translateX.get(),
          event.velocityX,
          width,
          PLACE_ORDER.length,
          startIndex,
        );
        if (nextIndex === startIndex) {
          translateX.set(withSpring(-startIndex * width, snapSpring));
          return;
        }
        translateX.set(
          withSpring(
            -nextIndex * width,
            { ...snapSpring, velocity: event.velocityX },
            (finished) => {
              if (finished) {
                scheduleOnRN(commitPlace, nextIndex);
              }
            },
          ),
        );
      })
      .onFinalize(() => {
        lockOwner.set(0);
      });
  }, [
    commitPlace,
    dragStartX,
    focused,
    lockAtEnd,
    lockAtStart,
    lockOwner,
    pageWidth,
    snapSpring,
    swipeEnabled,
    tap,
    takeOverX,
    touchStartX,
    touchStartY,
    translateX,
  ]);

  useEffect(() => {
    if (!focused) {
      return;
    }
    setPagerPan(pan);
    return () => setPagerPan(null);
  }, [focused, pan, setPagerPan]);

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.viewport, { backgroundColor: theme.color.canvas }]}>
        <Animated.View
          style={[
            styles.row,
            { width: windowWidth * PLACE_ORDER.length, backgroundColor: theme.color.canvas },
            rowStyle,
          ]}
        >
          {PLACE_ORDER.map((place, index) => (
            <PlacePage
              key={place}
              place={place}
              index={index}
              width={windowWidth}
              pageWidth={pageWidth}
              tap={tap}
              tapProgress={tapProgress}
            />
          ))}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

type PlacePageProps = {
  place: PlaceId;
  index: number;
  width: number;
  pageWidth: SharedValue<number>;
  tap: SharedValue<PlaceTapTransition | null>;
  tapProgress: SharedValue<number>;
};

/** One home in the row. During a tap it may stand in another slot, hide or fade. */
function PlacePage({ place, index, width, pageWidth, tap, tapProgress }: PlacePageProps) {
  const theme = useKitTheme();
  const frameStyle = useAnimatedStyle(() => {
    const frame = placeTapPageFrame(index, tap.get(), tapProgress.get());
    return {
      opacity: frame.opacity,
      transform: [{ translateX: frame.offsetPages * pageWidth.get() }],
    };
  });

  return (
    <Animated.View
      collapsable={false}
      style={[styles.page, { width, backgroundColor: theme.color.canvas }, frameStyle]}
    >
      <PlaceHome place={place} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    overflow: "hidden",
  },
  row: {
    flex: 1,
    flexDirection: "row",
  },
  page: {
    flexGrow: 0,
    flexShrink: 0,
  },
});

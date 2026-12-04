import { useMemo, useRef } from "react";
import type { ScrollViewProps } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { placeScrollEdges } from "./place-swipe";
import { usePlaceSwipeOptional } from "./place-swipe-context";

let nextLockId = 1;

type SwipeLockedScrollViewProps = Omit<ScrollViewProps, "horizontal" | "onScroll">;

/**
 * A sideways ScrollView inside a place home (Tab bar revision 2026-12-03,
 * rule 5). A horizontal gesture that starts on it moves it only; the tab
 * swipe takes over at its edge when the finger keeps going
 * (`placeSwipeLockYields`). It does not bounce, so at the edge only the row
 * moves. Outside a place pager it is a plain horizontal ScrollView.
 */
export function SwipeLockedScrollView({
  children,
  onLayout,
  onContentSizeChange,
  ...props
}: SwipeLockedScrollViewProps) {
  const swipe = usePlaceSwipeOptional();
  const idRef = useRef(0);
  if (idRef.current === 0) {
    idRef.current = nextLockId;
    nextLockId += 1;
  }
  const id = idRef.current;
  const offsetX = useSharedValue(0);
  const contentWidth = useSharedValue(0);
  const viewportWidth = useSharedValue(0);
  const lockOwner = swipe?.lockOwner;
  const lockAtStart = swipe?.lockAtStart;
  const lockAtEnd = swipe?.lockAtEnd;
  const pagerPan = swipe?.pagerPan ?? null;

  const onScroll = useAnimatedScrollHandler((event) => {
    offsetX.set(event.contentOffset.x);
    contentWidth.set(event.contentSize.width);
    viewportWidth.set(event.layoutMeasurement.width);
    if (lockOwner && lockAtStart && lockAtEnd && lockOwner.get() === id) {
      const edges = placeScrollEdges(
        event.contentOffset.x,
        event.contentSize.width,
        event.layoutMeasurement.width,
      );
      lockAtStart.set(edges.atStart);
      lockAtEnd.set(edges.atEnd);
    }
  });

  // `claim` marks the touch as started on this content; it never activates.
  // `scroll` is the ScrollView's own pan, allowed to run with the pager's pan
  // so the pager can still take over at the edge.
  const gesture = useMemo(() => {
    const claim = Gesture.Manual()
      .enabled(Boolean(lockOwner))
      .onTouchesDown(() => {
        if (!lockOwner || !lockAtStart || !lockAtEnd) {
          return;
        }
        const edges = placeScrollEdges(offsetX.get(), contentWidth.get(), viewportWidth.get());
        lockOwner.set(id);
        lockAtStart.set(edges.atStart);
        lockAtEnd.set(edges.atEnd);
      });
    const scroll = pagerPan
      ? Gesture.Native().simultaneousWithExternalGesture(pagerPan)
      : Gesture.Native();
    return Gesture.Simultaneous(claim, scroll);
  }, [contentWidth, id, lockAtEnd, lockAtStart, lockOwner, offsetX, pagerPan, viewportWidth]);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.ScrollView
        {...props}
        horizontal
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        onScroll={onScroll}
        onLayout={(event) => {
          viewportWidth.set(event.nativeEvent.layout.width);
          onLayout?.(event);
        }}
        onContentSizeChange={(width, height) => {
          contentWidth.set(width);
          onContentSizeChange?.(width, height);
        }}
      >
        {children}
      </Animated.ScrollView>
    </GestureDetector>
  );
}

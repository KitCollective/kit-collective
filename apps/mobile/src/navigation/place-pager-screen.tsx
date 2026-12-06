import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { PlaceHome, PlaceHomeLiveProvider } from "./place-homes";
import { PlacePager } from "./place-pager";
import type { PlaceId } from "./place-swipe";
import { usePlaceSwipe } from "./place-swipe-context";

const WIDE_BREAKPOINT = 1024;

type PlacePagerScreenProps = {
  place: PlaceId;
};

/**
 * Parent-overview swipe: the five bottom-nav homes page with the finger, and a
 * tab tap moves the same row. With reduced motion the row does not follow the
 * finger and a tap cross-fades. Wide layout and web stay one home, tap only.
 * Drill screens live in each tab's stack, so they never mount this.
 */
export function PlacePagerScreen({ place }: PlacePagerScreenProps) {
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { setHostedPlace } = usePlaceSwipe();
  const theme = useKitTheme();
  const reduceMotion = theme.motion.reduced;
  const isWide = width >= WIDE_BREAKPOINT;
  const livePlace = focused ? place : null;

  useEffect(() => {
    if (focused) {
      setHostedPlace(place);
    }
  }, [focused, place, setHostedPlace]);

  const tree =
    isWide || Platform.OS === "web" ? (
      <PlaceHome place={place} />
    ) : (
      <PlacePager hostedPlace={place} focused={focused} swipeEnabled={!reduceMotion} />
    );

  return (
    <PlaceHomeLiveProvider livePlace={livePlace}>
      <View style={{ flex: 1, backgroundColor: theme.color.canvas }}>{tree}</View>
    </PlaceHomeLiveProvider>
  );
}

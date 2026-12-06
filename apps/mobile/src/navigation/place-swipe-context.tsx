import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Gesture } from "react-native-gesture-handler";
import { type SharedValue, useSharedValue } from "react-native-reanimated";
import type { PlaceId } from "./place-swipe";

/** Slides the shown place's row to a place, then navigates there. */
type PlaceTapDriver = (place: PlaceId) => void;

type PlacePan = ReturnType<typeof Gesture.Pan>;

type PlaceSwipeContextValue = {
  hostedPlace: PlaceId | null;
  setHostedPlace: (place: PlaceId) => void;
  /**
   * The place whose pager drives tab taps right now, or null. While set, the
   * tab bar holds back taps on the other tabs (`placeTabIntercepted`).
   */
  drivingPlace: PlaceId | null;
  /** The focused pager registers itself; the returned function unregisters. */
  registerTapDriver: (place: PlaceId, driver: PlaceTapDriver) => () => void;
  /** Hands a held-back tab tap to the driving pager. */
  driveTap: (place: PlaceId) => void;
  /**
   * Swipe lock (Tab bar revision 2026-12-03, rule 5). The id of the sideways
   * content the current touch started on (0 = none), and where that content
   * stands. Written on the UI thread by `SwipeLockedScrollView`, read by the
   * pager's pan.
   */
  lockOwner: SharedValue<number>;
  lockAtStart: SharedValue<boolean>;
  lockAtEnd: SharedValue<boolean>;
  /**
   * The focused pager's pan. Sideways content recognizes alongside it, or
   * UIKit fails the pan as soon as the content starts to scroll and the tab
   * swipe could never take over at the edge.
   */
  pagerPan: PlacePan | null;
  setPagerPan: (pan: PlacePan | null) => void;
};

const PlaceSwipeContext = createContext<PlaceSwipeContextValue | null>(null);

export function PlaceSwipeProvider({ children }: { children: ReactNode }) {
  const [hostedPlace, setHostedPlace] = useState<PlaceId | null>(null);
  const [drivingPlace, setDrivingPlace] = useState<PlaceId | null>(null);
  const driverRef = useRef<{ place: PlaceId; driver: PlaceTapDriver } | null>(null);
  const lockOwner = useSharedValue(0);
  const lockAtStart = useSharedValue(true);
  const lockAtEnd = useSharedValue(true);
  const [pagerPan, setPagerPan] = useState<PlacePan | null>(null);

  const registerTapDriver = useCallback((place: PlaceId, driver: PlaceTapDriver) => {
    const entry = { place, driver };
    driverRef.current = entry;
    setDrivingPlace(place);
    return () => {
      if (driverRef.current === entry) {
        driverRef.current = null;
        setDrivingPlace(null);
      }
    };
  }, []);

  const driveTap = useCallback((place: PlaceId) => {
    driverRef.current?.driver(place);
  }, []);

  const value = useMemo(
    () => ({
      hostedPlace,
      setHostedPlace,
      drivingPlace,
      registerTapDriver,
      driveTap,
      lockOwner,
      lockAtStart,
      lockAtEnd,
      pagerPan,
      setPagerPan,
    }),
    [
      driveTap,
      drivingPlace,
      hostedPlace,
      lockAtEnd,
      lockAtStart,
      lockOwner,
      pagerPan,
      registerTapDriver,
    ],
  );

  return <PlaceSwipeContext.Provider value={value}>{children}</PlaceSwipeContext.Provider>;
}

export function usePlaceSwipe(): PlaceSwipeContextValue {
  const context = useContext(PlaceSwipeContext);
  if (!context) {
    throw new Error("usePlaceSwipe must be used within PlaceSwipeProvider");
  }
  return context;
}

export function usePlaceSwipeOptional(): PlaceSwipeContextValue | null {
  return useContext(PlaceSwipeContext);
}

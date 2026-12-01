import { useEffect, useState } from "react";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { claimFoundMoment, type FoundMomentPhase, openingFoundMoment } from "./found-moment";

/** Starts the moment once the photo is on screen: loaded, and the Ønsker tab is the one shown. */
export function useFoundMoment(key: string, isNewMatch: boolean, onScreen: boolean) {
  const theme = useKitTheme();
  // Latched at mount: a refetch that says "seen" must not cut the moment off.
  const [phase, setPhase] = useState<FoundMomentPhase>(() => openingFoundMoment(key, isNewMatch));
  const [photoLoaded, setPhotoLoaded] = useState(false);

  useEffect(() => {
    if (phase !== "waiting" || !photoLoaded || !onScreen || !claimFoundMoment(key)) {
      return;
    }
    performHaptic(theme, "success");
    setPhase("played");
  }, [phase, photoLoaded, onScreen, key, theme]);

  return { phase, onPhotoLoaded: () => setPhotoLoaded(true) };
}

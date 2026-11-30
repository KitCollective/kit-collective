import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { CaptureLoadingScreen } from "@/capture/capture-loading-screen";
import { createPersistedCaptureSession, readPrefilledClub } from "@/capture/captureFlow";
import { dismissUploadSourcePicker, expoUploadFilesAdapter } from "@/capture/expoPickerAdapters";
import { pickWithBestGalleryPicker } from "@/capture/ownPicker";
import { photoLibrary } from "@/capture/photoLibrary";
import type { PhotoLibrary } from "@/capture/photoLibraryTypes";
import { PickPhotosScreen } from "@/capture/pick-photos-screen";
import {
  scheduleUploadWhenPresented,
  type TransitionNavigation,
} from "@/capture/upload-capture-presentation";
import { runUploadCapture, startUploadCaptureWhenPresented } from "@/capture/uploadCaptureSession";
import { useCaptureLanding } from "@/capture/use-capture-landing";
import { readReduceMotion } from "@/theme/use-reduce-motion";

const PICKING_CAPTION = "Åbner dine billeder …";
const BUILDING_CAPTION = "Forbereder trøjen …";

/** The app's own picker, up until it hands back the chosen photos or null for none. */
type OwnPickerRequest = { library: PhotoLibrary; done: (uris: string[] | null) => void };

type CaptureTransitionNavigation = ReturnType<typeof useNavigation> & TransitionNavigation;

/**
 * Upload loading route. The presentation scheduler guarantees loading paints before
 * Photos/Files opens; this route only maps the settled result to navigation.
 */
export default function CaptureLoadingRoute() {
  const router = useRouter();
  const navigation = useNavigation<CaptureTransitionNavigation>();
  const landingFor = useCaptureLanding();
  // The effect below runs once; keep the latest landing rule without re-running it.
  const landingForRef = useRef(landingFor);
  landingForRef.current = landingFor;
  const params = useLocalSearchParams<{
    prefilledClubId?: string;
    prefilledClubLabel?: string;
  }>();
  // Read once so the effect below runs exactly once (params identity changes per render).
  const [prefilledClub] = useState(() => readPrefilledClub(params));
  const [caption, setCaption] = useState(PICKING_CAPTION);
  const startedRef = useRef(false);
  const [ownPicker, setOwnPicker] = useState<OwnPickerRequest | null>(null);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    let active = true;
    // "Fotos" is the app's own picker where it can read the library, else the system's.
    const adapter = {
      ...expoUploadFilesAdapter,
      pickGalleryPhotos: (
        options: Parameters<typeof expoUploadFilesAdapter.pickGalleryPhotos>[0],
      ) =>
        pickWithBestGalleryPicker({
          library: photoLibrary,
          own: (library) =>
            new Promise<string[] | null>((resolve) => {
              setOwnPicker({
                library,
                done: (uris) => {
                  setOwnPicker(null);
                  resolve(uris);
                },
              });
            }),
          system: () => expoUploadFilesAdapter.pickGalleryPhotos(options),
        }),
    };
    const cleanup = startUploadCaptureWhenPresented({
      scheduleWhenPresented: (run) =>
        scheduleUploadWhenPresented(navigation, readReduceMotion, run),
      runPick: ({ onSourceChosen }) =>
        runUploadCapture(adapter, createPersistedCaptureSession, {
          prefilledClub,
          onSourceChosen,
          onBuildStart: () => {
            if (active) {
              setCaption(BUILDING_CAPTION);
            }
          },
        }),
      dismissSourcePicker: dismissUploadSourcePicker,
      onResult: (result) => {
        if (result.status === "cancelled") {
          router.dismiss();
          return;
        }
        router.replace(landingForRef.current(result.sessionId));
      },
    });

    return () => {
      active = false;
      cleanup();
    };
  }, [navigation, prefilledClub, router]);

  if (ownPicker) {
    return (
      <PickPhotosScreen
        library={ownPicker.library}
        onPicked={(uris) => ownPicker.done(uris)}
        onClose={() => ownPicker.done(null)}
        onCamera={() => router.replace({ pathname: "/(capture)/capture", params })}
      />
    );
  }

  return <CaptureLoadingScreen caption={caption} />;
}

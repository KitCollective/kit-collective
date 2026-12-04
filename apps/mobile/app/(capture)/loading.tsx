import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { CaptureLoadingScreen } from "@/capture/capture-loading-screen";
import {
  createPersistedCaptureSession,
  loadPersistedCaptureSession,
  readPrefilledClub,
} from "@/capture/captureFlow";
import { dismissUploadSourcePicker, expoUploadFilesAdapter } from "@/capture/expoPickerAdapters";
import { pickWithBestGalleryPicker } from "@/capture/ownPicker";
import { photoLibrary } from "@/capture/photoLibrary";
import type { PhotoLibrary } from "@/capture/photoLibraryTypes";
import { PickPhotosScreen } from "@/capture/pick-photos-screen";
import { handOffPrepare, stampPrepareHandoff } from "@/capture/prepareHandoff";
import type { PrepareProgress } from "@/capture/preparePhotos";
import { StageHost } from "@/capture/stage-host";
import { StageScreen } from "@/capture/stage-screen";
import {
  scheduleUploadWhenPresented,
  type TransitionNavigation,
} from "@/capture/upload-capture-presentation";
import { runUploadCapture, startUploadCaptureWhenPresented } from "@/capture/uploadCaptureSession";
import { useCaptureLanding, useCaptureVisionOn } from "@/capture/use-capture-landing";
import { copy } from "@/locales";
import { readReduceMotion } from "@/theme/use-reduce-motion";

/** The app's own picker, up until it hands back the chosen photos or null for none. */
type OwnPickerRequest = { library: PhotoLibrary; done: (uris: string[] | null) => void };

type CaptureTransitionNavigation = ReturnType<typeof useNavigation> & TransitionNavigation;

/** The add flow's one stage, from "Sortér" until the overview takes over. */
type StageRun = {
  thumbs: string[];
  exported: PrepareProgress | null;
  sessionId: string | null;
};

/**
 * Upload loading route. The presentation scheduler guarantees loading paints before
 * Photos/Files opens. A bulk add sorted by Vision then plays the stage's beats 1–3 here, on one
 * mounted stage from "Sortér" to the stacks; every other pick maps the settled result to navigation.
 */
export default function CaptureLoadingRoute() {
  const router = useRouter();
  const navigation = useNavigation<CaptureTransitionNavigation>();
  const landingFor = useCaptureLanding();
  const visionOn = useCaptureVisionOn();
  /** The stage, once the picked photos are on their way to the pile. */
  const [stage, setStage] = useState<StageRun | null>(null);
  // The effect below runs once; keep the latest landing rule without re-running it.
  const landingForRef = useRef(landingFor);
  landingForRef.current = landingFor;
  const params = useLocalSearchParams<{
    prefilledClubId?: string;
    prefilledClubLabel?: string;
  }>();
  // Read once so the effect below runs exactly once (params identity changes per render).
  const [prefilledClub] = useState(() => readPrefilledClub(params));
  const [caption, setCaption] = useState(copy.capture.loading.picking);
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
                  if (!uris) {
                    setStage(null);
                  }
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
              setCaption(copy.capture.loading.building);
            }
          },
        }),
      dismissSourcePicker: dismissUploadSourcePicker,
      onResult: (result) => {
        if (result.status === "cancelled") {
          handOffPrepare(null);
          router.dismiss();
          return;
        }
        const landing = landingForRef.current(result.sessionId);
        if (landing.pathname === "/(capture)/overview") {
          // The stage carries the picker's progress itself; nothing waits in the handoff.
          handOffPrepare(null);
          const { sessionId } = result;
          setStage((current) => ({
            thumbs: current?.thumbs ?? loadPersistedCaptureSession(sessionId)?.orderedUris ?? [],
            exported: current?.exported ?? null,
            sessionId,
          }));
          return;
        }
        stampPrepareHandoff(result.sessionId);
        router.replace(landingForRef.current(result.sessionId));
      },
    });

    return () => {
      active = false;
      cleanup();
    };
  }, [navigation, prefilledClub, router]);

  const picker = ownPicker ? (
    <PickPhotosScreen
      library={ownPicker.library}
      onPicked={(uris) => ownPicker.done(uris)}
      onClose={() => ownPicker.done(null)}
      onCamera={() => router.replace({ pathname: "/(capture)/capture", params })}
      sortsWithVision={visionOn}
      onPreparing={(preparing) =>
        setStage((current) =>
          preparing
            ? {
                thumbs: current?.thumbs ?? preparing.ids,
                exported: preparing.progress,
                sessionId: null,
              }
            : null,
        )
      }
    />
  ) : null;

  return (
    <StageHost
      picker={picker}
      stage={
        stage ? (
          <StageScreen
            thumbs={stage.thumbs}
            exported={stage.exported}
            sessionId={stage.sessionId}
          />
        ) : null
      }
      loading={<CaptureLoadingScreen caption={caption} />}
    />
  );
}

import { PHOTO_ROLES } from "@kit/domain";
import { useMemo } from "react";
import { loadPersistedCaptureSession } from "@/capture/captureFlow";
import { getActiveDraft, photoUriForRole } from "@/capture/captureSession";
import { AnalysisView } from "@/first-session/analysis-view";

type VisionFailedScreenProps = {
  captureSessionId: string | null;
  /** Opens the door; the photo carries on to jersey details. */
  onFillSelf: () => void;
  /** Back to the source sheet. */
  onTryAnother: () => void;
};

/**
 * Own photo only: Vision could not recognise the jersey. The photo stays on
 * screen, the message says what happened, and both ways out sit under it.
 */
export function VisionFailedScreen({
  captureSessionId,
  onFillSelf,
  onTryAnother,
}: VisionFailedScreenProps) {
  const photoUri = useMemo(() => {
    const state = captureSessionId ? loadPersistedCaptureSession(captureSessionId) : null;
    const draft = state ? getActiveDraft(state) : null;
    if (!draft) {
      return null;
    }
    for (const role of PHOTO_ROLES) {
      const uri = photoUriForRole(draft, role);
      if (uri) {
        return uri;
      }
    }
    return null;
  }, [captureSessionId]);

  return (
    <AnalysisView
      status="failed"
      testID="vision-failed-stage"
      actionTestIdPrefix="vision-failed"
      photoUri={photoUri}
      onAction={(action) => (action === "fill-self" ? onFillSelf() : onTryAnother())}
    />
  );
}

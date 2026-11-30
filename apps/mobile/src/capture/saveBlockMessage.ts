import { copy } from "@/locales";
import type { CaptureJerseyDraft } from "./captureSessionTypes";

export function getSaveBlockMessage(draft: CaptureJerseyDraft): string | null {
  if (draft.photos.length === 0) {
    return copy.capture.save.missingPhoto;
  }
  if (!draft.clubId && !draft.nationalTeamId) {
    return copy.capture.save.missingSide;
  }
  if (!draft.seasonId) {
    return copy.capture.save.missingSeason;
  }
  if (!draft.kitTypeSelected) {
    return copy.capture.save.missingType;
  }
  if (!draft.sizeSelected) {
    return copy.capture.save.missingSize;
  }
  if (!draft.conditionSelected) {
    return copy.capture.save.missingCondition;
  }
  return null;
}

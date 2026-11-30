import { copy } from "@/locales";

/**
 * Collector-facing save-failure message. The retry lives in the toast's own action, so the
 * message keeps just the meaning.
 */
export function saveFailureMessage(offline: boolean): string {
  return offline ? copy.capture.save.failedOffline : copy.capture.save.failed;
}

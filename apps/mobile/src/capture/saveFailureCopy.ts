/**
 * Collector-facing save-failure copy (Danish-first per the lock). The retry lives in the
 * toast's own **Prøv igen** action, so the message keeps just the meaning.
 */
export const SAVE_JERSEY_FAILURE_MESSAGE = "Kunne ikke gemme trøjen";
export const SAVE_JERSEY_OFFLINE_MESSAGE = "Du er offline. Fotos er gemt på telefonen";

export function saveFailureMessage(offline: boolean): string {
  return offline ? SAVE_JERSEY_OFFLINE_MESSAGE : SAVE_JERSEY_FAILURE_MESSAGE;
}

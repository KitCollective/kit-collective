/**
 * The found-wish moment: grey to colour, an underline that draws and one success haptic, once per
 * Match (docs/design-system.md → Trøjerummet 6: motion). The server marks a Match seen when the
 * list is read, so only what played in this run of the app has to be remembered here.
 */
export type FoundMomentPhase = "none" | "waiting" | "played";

const played = new Set<string>();

export const foundMomentKey = (wishId: string, jerseyId: string) => `${wishId}:${jerseyId}`;

/** What a found wish starts as: grey while the moment is still owed. */
export function openingFoundMoment(key: string, isNewMatch: boolean): FoundMomentPhase {
  return isNewMatch && !played.has(key) ? "waiting" : "none";
}

/** True the one time the moment of this Match may start. */
export function claimFoundMoment(key: string): boolean {
  if (played.has(key)) {
    return false;
  }
  played.add(key);
  return true;
}

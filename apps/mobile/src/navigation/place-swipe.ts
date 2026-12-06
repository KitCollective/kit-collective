import { project } from "@/components/gesture-physics";

/**
 * The five places left to right, the same order as the tab bar
 * (docs/design-system.md → Tab bar, revision 2026-12-03). Samling sits in the center.
 */
export const PLACE_ORDER = ["search", "inbox", "collection", "wishlist", "profile"] as const;
export type PlaceId = (typeof PLACE_ORDER)[number];

export const PLACE_HREFS = {
  collection: "/(tabs)/collection",
  inbox: "/(tabs)/inbox",
  search: "/(tabs)/search",
  wishlist: "/(tabs)/wishlist",
  profile: "/(tabs)/profile",
} as const;

/** +1 is toward Profil (swipe left). −1 is toward Søg (swipe right). */
export type PlaceSwipeDirection = 1 | -1;

export function placeIndex(place: PlaceId): number {
  return PLACE_ORDER.indexOf(place);
}

export function placeAtIndex(index: number): PlaceId | null {
  return PLACE_ORDER[index] ?? null;
}

/** The place a NativeTabs Trigger name stands for, or null. */
export function placeFromTabName(name: string): PlaceId | null {
  return PLACE_ORDER.find((place) => place === name) ?? null;
}

/**
 * Whether a tap on `tab` is held back from NativeTabs so the shown place's
 * pager can slide first (Tab bar revision 2026-12-03, rule 4). Only while a
 * pager drives taps (`drivingPlace`), and never for the tab already shown:
 * its re-tap stays native (pop to top, scroll to top).
 */
export function placeTabIntercepted(tab: PlaceId, drivingPlace: PlaceId | null): boolean {
  return drivingPlace !== null && tab !== drivingPlace;
}

/**
 * A tap from the shown place to another one. `slide` travels like a swipe;
 * `fade` is the reduced-motion cross-fade, with no travel.
 */
export type PlaceTapTransition = { from: number; to: number; mode: "slide" | "fade" };

export function placeTapTransition(
  from: number,
  to: number,
  reducedMotion: boolean,
): PlaceTapTransition | null {
  "worklet";
  if (from === to || placeAtIndex(from) === null || placeAtIndex(to) === null) {
    return null;
  }
  return { from, to, mode: reducedMotion ? "fade" : "slide" };
}

/**
 * The row index the tap settles on. A slide moves the row one page toward the
 * target, even for a jump, because the target stands in next door. A fade
 * does not move the row.
 */
export function placeTapLandingIndex(transition: PlaceTapTransition | null): number | null {
  "worklet";
  if (!transition) {
    return null;
  }
  if (transition.mode === "fade") {
    return transition.from;
  }
  return transition.from + Math.sign(transition.to - transition.from);
}

/**
 * Where one page of the row is drawn during a tap: `offsetPages` moves it
 * from its own slot (in page widths), `opacity` hides or fades it.
 * - Slide: the target is drawn at the landing slot; the places between are
 *   hidden, so a jump shows only the current place and the target.
 * - Fade: the target is drawn over the current slot. Whichever of the two is
 *   drawn on top (the later page in the row) carries the fade, so the cross-fade
 *   never shows the canvas through both.
 */
export function placeTapPageFrame(
  page: number,
  transition: PlaceTapTransition | null,
  progress: number,
): { offsetPages: number; opacity: number } {
  "worklet";
  if (!transition) {
    return { offsetPages: 0, opacity: 1 };
  }
  const { from, to, mode } = transition;
  if (mode === "fade") {
    if (page === to) {
      return { offsetPages: from - to, opacity: to > from ? progress : 1 };
    }
    if (page === from) {
      return { offsetPages: 0, opacity: to < from ? 1 - progress : 1 };
    }
    return { offsetPages: 0, opacity: 1 };
  }
  const landing = from + Math.sign(to - from);
  if (page === to) {
    return { offsetPages: landing - to, opacity: 1 };
  }
  const between = page > Math.min(from, to) && page < Math.max(from, to);
  return { offsetPages: 0, opacity: between ? 0 : 1 };
}

/** Whether sideways content is at its start and its end (1 pt slack). */
export function placeScrollEdges(
  offsetX: number,
  contentWidth: number,
  viewportWidth: number,
): { atStart: boolean; atEnd: boolean } {
  "worklet";
  const max = Math.max(0, contentWidth - viewportWidth);
  return { atStart: offsetX <= 1, atEnd: offsetX >= max - 1 };
}

/**
 * Swipe lock (Tab bar revision 2026-12-03, rule 5): may the tab swipe take a
 * horizontal gesture? Always, unless it started on sideways content
 * (`onContent`). Then only once that content is at its edge in the finger's
 * direction: a finger to the left needs its end, to the right its start.
 */
export function placeSwipeLockYields(
  translationX: number,
  onContent: boolean,
  atStart: boolean,
  atEnd: boolean,
): boolean {
  "worklet";
  if (!onContent) {
    return true;
  }
  if (translationX < 0) {
    return atEnd;
  }
  if (translationX > 0) {
    return atStart;
  }
  return false;
}

/** Horizontal travel before a place pan activates. */
export const PLACE_PAN_ACTIVE_X = 12;
/** Vertical travel that fails a place pan so lists can scroll. */
export const PLACE_PAN_FAIL_Y = 16;

/**
 * NativeTabs can leave the outgoing tab on-screen for a few frames after
 * `focused` flips. Keep the row on the swiped page until this window has
 * passed, then park on the host page off-screen.
 */
export const PLACE_PAGER_HOLD_AFTER_BLUR_MS = 450;

/** Snap a finger-followed row to a page index. One gesture moves at most one page. */
export function placePagerSnapIndex(
  translateX: number,
  velocityX: number,
  pageWidth: number,
  pageCount: number,
  startIndex: number,
): number {
  "worklet";
  if (pageWidth <= 0 || pageCount <= 0) {
    return 0;
  }
  const last = pageCount - 1;
  const start = Math.max(
    0,
    Math.min(last, Number.isFinite(startIndex) ? Math.round(startIndex) : 0),
  );
  const projected = translateX + project(velocityX);
  const raw = Math.round(-projected / pageWidth);
  const next = Math.max(start - 1, Math.min(start + 1, raw));
  return Math.max(0, Math.min(last, next));
}

export function placePagerHoldUntilAfterBlur(
  focused: boolean,
  previousHoldUntilMs: number | null,
  nowMs: number,
): number | null {
  if (focused) {
    return null;
  }
  if (previousHoldUntilMs != null) {
    return previousHoldUntilMs;
  }
  return nowMs + PLACE_PAGER_HOLD_AFTER_BLUR_MS;
}

export function placePagerHoldsNeighbourPages(
  focused: boolean,
  holdUntilMs: number | null,
  nowMs: number,
): boolean {
  if (focused) {
    return true;
  }
  return holdUntilMs != null && nowMs < holdUntilMs;
}

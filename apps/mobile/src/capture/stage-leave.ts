/**
 * Leaving the add flow's stage while Vision works on (design system, "Revision 2026-12-04 · Ét
 * flow · upload først, løbende trøjer", "Gå ud – vi giver besked"). Pure: the stage and its push
 * sheet (`stage-leave-sheet.tsx`) ask it what back means and what a tap does.
 */
import type { PushState } from "@/notify/push-device";

/**
 * - `close`: "Luk", as before: photos are still going up (leaving would stop them), nothing is
 *   left to tell about, or this phone has no push at all.
 * - `leave`: "Gå ud – vi giver besked": every photo is up, the server works on and sends one push
 *   when the jerseys are ready.
 */
export type StageBack = "close" | "leave";

export function stageBack({
  uploaded,
  working,
  push,
}: {
  /** Every photo is on the server. */
  uploaded: boolean;
  /** The server still groups or reads: a push is still to come. */
  working: boolean;
  /** Null until the phone has answered. */
  push: PushState | null;
}): StageBack {
  if (!uploaded || !working || push === "unavailable") {
    return "close";
  }
  return "leave";
}

/**
 * What a tap on back does. Leaving waits for push: without it the Collector would never hear
 * that the jerseys are ready, so the sheet asks first (decided by Nicklas 2026-12-04).
 */
export type LeaveTap = "close" | "leave" | "ask";

export function leaveTap({ back, push }: { back: StageBack; push: PushState | null }): LeaveTap {
  if (back === "close") {
    return "close";
  }
  return push === "on" ? "leave" : "ask";
}

/**
 * The sheet's "Slå beskeder til": the system's question while it may still be asked, the phone's
 * settings once the Collector has said no there.
 */
export function turnOnAction(push: PushState | null): "prompt" | "settings" {
  return push === "blocked" ? "settings" : "prompt";
}

/** After the answer: out once push reaches this phone, else the Collector stays on the stage. */
export function afterTurnOn(push: PushState | null): "leave" | "stay" {
  return push === "on" ? "leave" : "stay";
}

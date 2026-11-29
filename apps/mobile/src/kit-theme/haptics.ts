import type { HapticKind, HapticToken, Theme } from "./theme";

/** The device side of haptics. The app passes the Expo engine, tests pass a recording one. */
export type HapticEngine = Record<HapticKind, () => Promise<void>>;

/**
 * Plays the haptic a theme assigns to a moment. Never the only feedback: many devices
 * have haptics off or none at all, so a failure is ignored.
 */
export function playHaptic(engine: HapticEngine, theme: Theme, token: HapticToken): void {
  engine[theme.haptic[token]]().catch(() => undefined);
}

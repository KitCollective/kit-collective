import * as Haptics from "expo-haptics";
import { type HapticEngine, playHaptic } from "./haptics";
import type { HapticToken, Theme } from "./theme";

const expoEngine: HapticEngine = {
  selection: () => Haptics.selectionAsync(),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export function performHaptic(theme: Theme, token: HapticToken): void {
  playHaptic(expoEngine, theme, token);
}

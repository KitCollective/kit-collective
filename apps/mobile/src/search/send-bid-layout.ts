import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { buildTheme } from "@/kit-theme/theme";

/** Spacing is the same in both schemes, so a pure layout function reads it from a fixed build. */
const { space } = buildTheme({ scheme: "light", reduceMotion: false });

/**
 * Bottom padding of the Send bud dock (docs/design-system.md → Send bid).
 * Open number pad: the keyboard already covers the tab bar and home indicator, so sit just above it.
 * Closed number pad with the Tab bar showing (Android, where the foreign detail is a push inside
 * the Søg stack): clear the native tab bar and home indicator.
 * Closed number pad without a Tab bar (iOS, above the full-screen modal detail): the home
 * indicator only, no Tab bar inset.
 */
export function sendBidDockBottomPadding(
  keyboardVisible: boolean,
  safeAreaBottom: number,
  tabBarShown = true,
): number {
  if (keyboardVisible) {
    return space.sm;
  }
  return tabBarShown ? tabBarContentInset(safeAreaBottom) : Math.max(safeAreaBottom, space.lg);
}

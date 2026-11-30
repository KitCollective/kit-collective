import Toast from "react-native-toast-message";

import { saveFailureMessage } from "./saveFailureMessage";

/**
 * Fire-and-forget save-failure toast: the `error` type renders the danger chrome
 * (see components/toast-config.tsx) with a **Prøv igen** retry that re-runs Save.
 * Save never waits on the toast (docs/design-system.md → Toast).
 */
export function showSaveFailureToast(onRetry: () => void, { offline = false } = {}): void {
  Toast.show({
    type: "error",
    position: "bottom",
    text1: saveFailureMessage(offline),
    props: { onRetry },
  });
}

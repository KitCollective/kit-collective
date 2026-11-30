import { useEffect, useState } from "react";
import { Keyboard, Platform, View } from "react-native";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";

/**
 * Room under a sheet's content so the keyboard does not cover its field and button: the shared
 * Sheet does not move for the keyboard. Android resizes the window itself.
 */
export function KeyboardSpacer() {
  const insets = useStableSafeAreaInsets();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const shown = Keyboard.addListener("keyboardWillShow", (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hidden = Keyboard.addListener("keyboardWillHide", () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // The sheet already keeps the bottom safe area clear.
  return <View style={{ height: Math.max(0, height - insets.bottom) }} />;
}

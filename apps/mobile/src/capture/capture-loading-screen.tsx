import { ActivityIndicator, View } from "react-native";
import { loadingStyle } from "@/capture/capture-style";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";

/**
 * Lightweight transition surface for the Upload billeder branch of the capture
 * Chooser (docs/design-system.md → Patterns → Capture session). It covers the two
 * windows that used to flash a blank Samling: the gap after the Chooser Sheet's Modal
 * dismisses while the system picker opens, and the window after a pick while the
 * capture session is built. Not the branded splash plate and not the Vision "analysing"
 * screen (Save never waits on it; it just replaces itself with Confirm).
 */
export function CaptureLoadingScreen({ caption }: { caption: string }) {
  const theme = useKitTheme();

  return (
    <View
      style={loadingStyle(theme).screen}
      accessibilityRole="progressbar"
      accessibilityLabel={caption}
    >
      <ActivityIndicator color={theme.color.contentPrimary} />
      <Text variant="body" color="contentSecondary">
        {caption}
      </Text>
    </View>
  );
}

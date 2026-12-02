import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Banner } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";

// Design-system gap: docs/design-system.md locks neither an offline launch screen nor this copy.
// Composed like the jersey detail load error until `/to-design` decides.

/** Shown at launch when a session is stored but the API could not confirm it. */
export function RestoreFailedScreen({ onRetry }: { onRetry: () => void }) {
  const theme = useKitTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      testID="session-restore-error"
      style={[
        styles.screen,
        {
          backgroundColor: theme.color.canvas,
          paddingTop: insets.top + theme.space.sm,
          paddingHorizontal: theme.space.lg,
        },
      ]}
    >
      <Banner
        tone="danger"
        message={copy.auth.restoreFailed.message}
        action={
          <Button
            testID="session-restore-retry"
            label={copy.auth.restoreFailed.retry}
            variant="tertiary"
            onPress={onRetry}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});

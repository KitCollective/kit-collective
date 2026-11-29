import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Banner } from "@/components/catalog-ui";
import { Button } from "@/components/ui";
import { space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

// Design-system gap: docs/design-system.md locks neither an offline launch screen nor this copy.
// Composed like the jersey detail load error until `/to-design` decides.
export const RESTORE_FAILED_MESSAGE = "Kunne ikke få forbindelse. Prøv igen.";

/** Shown at launch when a session is stored but the API could not confirm it. */
export function RestoreFailedScreen({ onRetry }: { onRetry: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      testID="session-restore-error"
      style={[
        styles.screen,
        { backgroundColor: theme.canvas, paddingTop: insets.top + space.insetSm },
      ]}
    >
      <Banner
        tone="danger"
        message={RESTORE_FAILED_MESSAGE}
        action={
          <Button
            testID="session-restore-retry"
            label="Prøv igen"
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
    paddingHorizontal: space.insetMd,
  },
});

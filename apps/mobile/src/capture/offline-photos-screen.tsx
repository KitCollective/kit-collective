import { Image, ScrollView, View } from "react-native";
import { captureScrollStyle, offlineGridStyle } from "@/capture/capture-style";
import { offlinePhotosCopy } from "@/capture/offline";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, IconButton, Inline, Inset, Screen, Stack, Text } from "@/ui";

type OfflinePhotosScreenProps = {
  uris: string[];
  onRetry: () => void;
  onFillIn: () => void;
  onClose: () => void;
};

/** Board Tilføj · Offline · fotos gemt: the photos are the proof that nothing was lost. */
export function OfflinePhotosScreen({
  uris,
  onRetry,
  onFillIn,
  onClose,
}: OfflinePhotosScreenProps) {
  const theme = useKitTheme();
  const text = offlinePhotosCopy(uris.length);
  const scroll = captureScrollStyle(theme);
  const grid = offlineGridStyle(theme);

  return (
    <Screen testID="capture-offline" safeBottom>
      <Inset x="lg">
        <Inline align="center">
          <IconButton
            icon="close"
            label={copy.capture.common.close}
            testID="confirm-close"
            onPress={onClose}
          />
        </Inline>
      </Inset>
      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          <Stack gap="sm">
            <Text variant="screenTitle" accessibilityRole="header">
              {text.title}
            </Text>
            <Text variant="body" color="contentSecondary">
              {text.body}
            </Text>
          </Stack>
        </Inset>
        <View style={grid.grid}>
          {uris.map((uri) => (
            <View key={uri} style={grid.cell}>
              <Image source={{ uri }} style={grid.photo} accessibilityIgnoresInvertColors />
            </View>
          ))}
        </View>
      </ScrollView>
      <Inset x="lg">
        <Stack gap="sm">
          <Button label={text.retry} onPress={onRetry} testID="capture-offline-retry" />
          <Button
            label={text.manual}
            variant="secondary"
            onPress={onFillIn}
            testID="capture-offline-manual"
          />
        </Stack>
      </Inset>
    </Screen>
  );
}

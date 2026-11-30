import { Image, ScrollView, View } from "react-native";
import { captureScrollStyle, offlineGridStyle } from "@/capture/capture-style";
import { offlinePhotosCopy } from "@/capture/offline";
import { useKitTheme } from "@/kit-theme";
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
  const copy = offlinePhotosCopy(uris.length);
  const scroll = captureScrollStyle(theme);
  const grid = offlineGridStyle(theme);

  return (
    <Screen testID="capture-offline" safeBottom>
      <Inline>
        <IconButton icon="close" label="Luk" testID="confirm-close" onPress={onClose} />
      </Inline>
      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          <Stack gap="sm">
            <Text variant="screenTitle" accessibilityRole="header">
              {copy.title}
            </Text>
            <Text variant="body" color="contentSecondary">
              {copy.body}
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
          <Button label={copy.retry} onPress={onRetry} testID="capture-offline-retry" />
          <Button
            label={copy.manual}
            variant="secondary"
            onPress={onFillIn}
            testID="capture-offline-manual"
          />
        </Stack>
      </Inset>
    </Screen>
  );
}

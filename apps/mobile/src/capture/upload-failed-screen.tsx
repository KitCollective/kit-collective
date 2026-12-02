import { ScrollView } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, FailedPhotos, IconButton, Inline, Inset, Screen, Stack, Text } from "@/ui";
import { captureScrollStyle } from "./capture-style";
import type { FailedUploadView } from "./hangBatch";

type UploadFailedScreenProps = {
  view: FailedUploadView;
  retrying: boolean;
  onRetryAll: () => void;
  onRetryOne: (draftId: string) => void;
  onContinue: () => void;
  onClose: () => void;
};

/** Board 15 · Upload fejlede: what did not get up, and nothing else is lost. */
export function UploadFailedScreen({
  view,
  retrying,
  onRetryAll,
  onRetryOne,
  onContinue,
  onClose,
}: UploadFailedScreenProps) {
  const scroll = captureScrollStyle(useKitTheme());

  return (
    <Screen testID="capture-upload-failed" safeBottom>
      <Inset x="lg">
        <Inline align="center">
          <IconButton
            icon="close"
            label={copy.capture.common.close}
            testID="upload-failed-close"
            onPress={onClose}
          />
        </Inline>
      </Inset>
      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          <Stack gap="sm">
            <Text variant="screenTitle" accessibilityRole="header">
              {view.title}
            </Text>
            <Text variant="body" color="contentSecondary">
              {view.caption}
            </Text>
          </Stack>
        </Inset>
        <FailedPhotos
          photos={view.photos.map((photo, index) => ({
            key: photo.key,
            uri: photo.uri,
            label: photo.label,
            testID: `upload-failed-photo-${index}`,
          }))}
          disabled={retrying}
          onPress={(key) => {
            const photo = view.photos.find((entry) => entry.key === key);
            if (photo) {
              onRetryOne(photo.draftId);
            }
          }}
        />
      </ScrollView>
      <Inset x="lg" y="md">
        <Stack gap="sm">
          <Button
            label={view.retryLabel}
            testID="upload-failed-retry"
            loading={retrying}
            onPress={onRetryAll}
          />
          <Button
            variant="secondary"
            label={view.continueLabel}
            testID="upload-failed-continue"
            disabled={retrying}
            onPress={onContinue}
          />
        </Stack>
      </Inset>
    </Screen>
  );
}

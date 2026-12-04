import { ScrollView } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, FailedPhotos, Inset, PresentedHeader, Screen, Stack, Text } from "@/ui";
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
      <PresentedHeader
        title={view.title}
        onClose={onClose}
        closeLabel={copy.capture.common.close}
        closeTestID="upload-failed-close"
      />
      <ScrollView style={scroll.fill} contentContainerStyle={scroll.content}>
        <Inset x="lg">
          <Text variant="body" color="contentSecondary">
            {view.caption}
          </Text>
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

import type { CatalogPickerItem, CollectionJersey } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { useCaptureChooser } from "@/capture/capture-chooser";
import { savedSheetStyle } from "@/capture/capture-style";
import { buildSavedSheetModel, pickSavedFrontPhoto } from "@/capture/confirmSheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Inline, JerseyPhoto, Sheet, Stack, Text } from "@/ui";

type PostSaveSheetProps = {
  visible: boolean;
  savedClub: CatalogPickerItem | null;
  savedSeasonLabel: string | null;
  savedJersey: CollectionJersey | null;
  /** Running collection count; null while unknown (the line is omitted). */
  savedCount: number | null;
  onDismiss: () => void;
};

/** Board Tilføj · Gemt: the jersey, the word, and three ways on. */
export function PostSaveSheet({
  visible,
  savedClub,
  savedSeasonLabel,
  savedJersey,
  savedCount,
  onDismiss,
}: PostSaveSheetProps) {
  const router = useRouter();
  const theme = useKitTheme();
  const captureChooser = useCaptureChooser();
  const { accessToken } = useAuth();

  const model = buildSavedSheetModel({
    club: savedClub,
    seasonLabel: savedSeasonLabel,
    kitType: savedJersey?.type ?? null,
    count: savedCount,
  });

  const frontPhoto = savedJersey ? pickSavedFrontPhoto(savedJersey.photos) : null;
  const photoSource = frontPhoto
    ? {
        uri: resolvePhotoUrl(frontPhoto.photoUrl, "grid"),
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }
    : undefined;

  const openChooser = (side?: { id: string; label: string } | null) => {
    // Close this Sheet and leave Confirm before presenting the Chooser: two
    // Sheets deep is not a supported depth (docs/design-system.md → Sheet).
    onDismiss();
    router.replace("/(tabs)/collection");
    captureChooser.open(side ?? null);
  };

  return (
    <Sheet
      visible={visible}
      title={model.title}
      titleHidden
      onDismiss={onDismiss}
      dismissLabel={copy.capture.common.close}
    >
      <Inline gap="lg">
        <View style={savedSheetStyle(theme).thumb}>
          <JerseyPhoto source={photoSource} />
        </View>
        <View style={savedSheetStyle(theme).text}>
          <Stack gap="xs">
            <Text variant="screenTitle" accessibilityRole="header">
              {model.title}
            </Text>
            {model.summary ? <Text variant="body">{model.summary}</Text> : null}
            {model.countLine ? (
              <Text variant="caption" color="contentSecondary">
                {model.countLine}
              </Text>
            ) : null}
          </Stack>
        </View>
      </Inline>
      <Stack gap="sm">
        <Button label={model.nextLabel} onPress={() => openChooser()} testID="post-save-next" />
        {model.sameSideLabel ? (
          <Button
            label={model.sameSideLabel}
            variant="secondary"
            onPress={() => openChooser(model.sameSide)}
            testID="post-save-same-side"
          />
        ) : null}
        <Button
          label={model.collectionLabel}
          variant="text"
          onPress={onDismiss}
          testID="post-save-to-collection"
        />
      </Stack>
    </Sheet>
  );
}

import type { ImageSourcePropType } from "react-native";
import type {
  JerseyDeleteConfirmCopy,
  PhotoChoice,
} from "@/jersey-detail/jersey-detail-view-model";
import { copy } from "@/locales";
import { Button, Inline, JerseyPhoto, ListRow, Sheet, Stack, Text } from "@/ui";

type MoreSheetProps = {
  visible: boolean;
  /** What a photo can be added of; empty at the photo cap. */
  photoChoices: readonly PhotoChoice[];
  onAddPhoto: (role: PhotoChoice["role"]) => void;
  onDelete: () => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

/** More: add a photo or a close-up, or delete the jersey. Facts are changed where they show. */
export function JerseyMoreSheet({
  visible,
  photoChoices,
  onAddPhoto,
  onDelete,
  onDismiss,
  onModalHide,
}: MoreSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={copy.jerseyDetail.moreSheet.title}
      dismissLabel={copy.jerseyDetail.moreSheet.dismiss}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
    >
      <Stack>
        {/* The drawing says "Tilføj eller skift fotos"; there is no way to swap a photo yet. */}
        {photoChoices.map((choice) => (
          <ListRow
            key={choice.role}
            variant="link"
            title={choice.title}
            onPress={() => onAddPhoto(choice.role)}
            testID={
              choice.role === "other"
                ? "jersey-detail-add-photo"
                : `jersey-detail-add-photo-${choice.role}`
            }
          />
        ))}
        <ListRow
          variant="destructive"
          title={copy.jerseyDetail.moreSheet.delete}
          onPress={onDelete}
          testID="jersey-detail-more-delete"
        />
      </Stack>
    </Sheet>
  );
}

type DeleteConfirmSheetProps = {
  visible: boolean;
  copy: JerseyDeleteConfirmCopy;
  photo?: ImageSourcePropType;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

/** Delete asks first: which jersey, and what happens to its photos and bids. */
export function JerseyDeleteConfirmSheet({
  visible,
  copy: confirm,
  photo,
  loading,
  onConfirm,
  onDismiss,
}: DeleteConfirmSheetProps) {
  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={confirm.title}
      dismissLabel={copy.jerseyDetail.deleteConfirm.dismiss}
      onDismiss={onDismiss}
    >
      <Inline gap="md">
        <JerseyPhoto source={photo} variant="thumb" />
        <Stack gap="xxs">
          <Text variant="heading">{confirm.jerseyTitle}</Text>
          <Text variant="caption" color="contentSecondary">
            {confirm.jerseyMeta}
          </Text>
        </Stack>
      </Inline>
      <Text variant="body">{confirm.consequence}</Text>
      <Stack gap="sm">
        <Button
          variant="destructive"
          label={confirm.confirmLabel}
          loading={loading}
          onPress={onConfirm}
          testID="jersey-detail-delete-confirm"
        />
        <Button variant="text" label={confirm.keepLabel} disabled={loading} onPress={onDismiss} />
      </Stack>
    </Sheet>
  );
}

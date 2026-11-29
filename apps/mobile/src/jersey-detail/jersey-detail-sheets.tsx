import type { ImageSourcePropType } from "react-native";
import type { JerseyDeleteConfirmCopy } from "@/jersey-detail/jersey-detail-view-model";
import { Button, Inline, JerseyPhoto, ListRow, Sheet, Stack, Text } from "@/ui";

const DISMISS_LABEL = "Luk";

type MoreSheetProps = {
  visible: boolean;
  /** False at the photo cap. */
  canAddPhoto: boolean;
  onAddPhoto: () => void;
  onDelete: () => void;
  onDismiss: () => void;
  onModalHide: () => void;
};

/** More: add a photo, or delete the jersey. Every fact is changed where it is shown. */
export function JerseyMoreSheet({
  visible,
  canAddPhoto,
  onAddPhoto,
  onDelete,
  onDismiss,
  onModalHide,
}: MoreSheetProps) {
  return (
    <Sheet
      visible={visible}
      title="Mere"
      dismissLabel={DISMISS_LABEL}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
    >
      <Stack>
        {canAddPhoto ? (
          // The drawing says "Tilføj eller skift fotos"; there is no way to swap a photo yet.
          <ListRow
            variant="link"
            title="Tilføj foto"
            onPress={onAddPhoto}
            testID="jersey-detail-add-photo"
          />
        ) : null}
        <ListRow
          variant="destructive"
          title="Slet trøjen"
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
  copy,
  photo,
  loading,
  onConfirm,
  onDismiss,
}: DeleteConfirmSheetProps) {
  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={copy.title}
      dismissLabel={DISMISS_LABEL}
      onDismiss={onDismiss}
    >
      <Inline gap="md">
        <JerseyPhoto source={photo} variant="thumb" />
        <Stack gap="xxs">
          <Text variant="heading">{copy.jerseyTitle}</Text>
          <Text variant="caption" color="contentSecondary">
            {copy.jerseyMeta}
          </Text>
        </Stack>
      </Inline>
      <Text variant="body">{copy.consequence}</Text>
      <Stack gap="sm">
        <Button
          variant="destructive"
          label={copy.confirmLabel}
          loading={loading}
          onPress={onConfirm}
          testID="jersey-detail-delete-confirm"
        />
        <Button variant="text" label={copy.keepLabel} disabled={loading} onPress={onDismiss} />
      </Stack>
    </Sheet>
  );
}

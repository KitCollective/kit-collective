import { StyleSheet, View } from "react-native";
import { Sheet } from "@/components/catalog-ui";
import {
  ListDangerRow,
  ListNavigateRow,
  ProfileRowDivider,
  ProfileSurfaceGroup,
} from "@/components/profile-ui";
import { space } from "@/theme/tokens";
import { WISH_MORE } from "@/wishlist/wishlist-view-model";

type WishMoreSheetProps = {
  visible: boolean;
  onDismiss: () => void;
  onModalHide: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function WishMoreSheet({
  visible,
  onDismiss,
  onModalHide,
  onEdit,
  onDelete,
}: WishMoreSheetProps) {
  return (
    <Sheet visible={visible} title={WISH_MORE.name} onDismiss={onDismiss} onModalHide={onModalHide}>
      <View style={styles.body}>
        <ProfileSurfaceGroup>
          <ListNavigateRow
            title={WISH_MORE.editLabel}
            onPress={onEdit}
            testID="wishlist-more-edit"
          />
          <ProfileRowDivider />
          <ListDangerRow
            title={WISH_MORE.deleteLabel}
            icon="trash-outline"
            onPress={onDelete}
            testID="wishlist-more-delete"
          />
        </ProfileSurfaceGroup>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: space.gapLg,
  },
});

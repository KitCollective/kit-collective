import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { ListRow, Sheet } from "@/ui";
import { wishSheetsStyle } from "./wish-sheets-style";
import type { WishRowView } from "./wishlist-view-model";

type WishMoreSheetProps = {
  visible: boolean;
  /** The wish More was opened on; kept while the sheet leaves. */
  wish: WishRowView | null;
  onDismiss: () => void;
  onModalHide: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function WishMoreSheet({
  visible,
  wish,
  onDismiss,
  onModalHide,
  onEdit,
  onDelete,
}: WishMoreSheetProps) {
  const style = wishSheetsStyle(useKitTheme());

  return (
    <Sheet
      visible={visible}
      title={wish?.title ?? copy.wishlist.more.name}
      sentence={wish ? [wish.season, wish.detail].filter(Boolean).join(", ") : undefined}
      dismissLabel={copy.wishlist.close}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
      testID="wishlist-more-sheet"
    >
      <View style={style.rows}>
        <ListRow
          variant="link"
          title={copy.wishlist.more.editLabel}
          onPress={onEdit}
          testID="wishlist-more-edit"
        />
        <ListRow
          variant="destructive"
          title={copy.wishlist.more.deleteLabel}
          onPress={onDelete}
          testID="wishlist-more-delete"
        />
      </View>
    </Sheet>
  );
}

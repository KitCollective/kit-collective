import { useRef } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Sheet } from "@/ui";
import { wishSheetsStyle } from "./wish-sheets-style";
import { type WishRowView, wishDeleteConfirm } from "./wishlist-view-model";

type WishDeleteSheetProps = {
  /** The wish about to be deleted; the sheet is open while there is one. */
  wish: WishRowView | null;
  onConfirm: () => void;
  onDismiss: () => void;
};

export function WishDeleteSheet({ wish, onConfirm, onDismiss }: WishDeleteSheetProps) {
  const style = wishSheetsStyle(useKitTheme());
  // The words stay while the sheet leaves, after the wish is cleared.
  const shown = useRef(wish);
  if (wish) shown.current = wish;
  const confirm = wishDeleteConfirm(shown.current ?? { subject: "" });

  return (
    <Sheet
      visible={wish !== null}
      variant="confirm"
      title={confirm.title}
      sentence={confirm.consequence}
      dismissLabel={copy.wishlist.close}
      onDismiss={onDismiss}
    >
      <View style={style.confirm}>
        <Button
          variant="destructive"
          label={confirm.confirmLabel}
          testID="wishlist-delete-confirm"
          onPress={onConfirm}
        />
        <Button variant="text" label={confirm.cancelLabel} onPress={onDismiss} />
      </View>
    </Sheet>
  );
}

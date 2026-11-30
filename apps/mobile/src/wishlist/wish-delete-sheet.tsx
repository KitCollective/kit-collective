import { useRef } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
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
  const copy = wishDeleteConfirm(shown.current ?? { subject: "" });

  return (
    <Sheet
      visible={wish !== null}
      variant="confirm"
      title={copy.title}
      sentence={copy.consequence}
      dismissLabel="Luk"
      onDismiss={onDismiss}
    >
      <View style={style.confirm}>
        <Button
          variant="destructive"
          label={copy.confirmLabel}
          testID="wishlist-delete-confirm"
          onPress={onConfirm}
        />
        <Button variant="text" label={copy.cancelLabel} onPress={onDismiss} />
      </View>
    </Sheet>
  );
}

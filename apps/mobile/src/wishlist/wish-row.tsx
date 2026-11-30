import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Button, Crest, IconButton, Text } from "@/ui";
import { wishRowStyle } from "./wish-row-style";
import { WISH_MORE, type WishRowView } from "./wishlist-view-model";

type WishRowProps = {
  row: WishRowView;
  action: "more" | "delete";
  onMore: () => void;
  onDelete: () => void;
};

export function WishRow({ row, action, onMore, onDelete }: WishRowProps) {
  const style = wishRowStyle(useKitTheme());

  return (
    <View style={style.row}>
      <View style={style.main} accessible accessibilityLabel={row.accessibilityLabel}>
        <Crest name={row.mark} size="md" />
        <View style={style.text}>
          <Text variant="headingSm">{row.title}</Text>
          <Text variant="caption" color="contentSecondary">
            {row.detail}
          </Text>
        </View>
        {row.season ? (
          <Text variant="seasonSm" color="contentSecondary">
            {row.season}
          </Text>
        ) : null}
      </View>
      {action === "delete" ? (
        <Button
          variant="text"
          label={WISH_MORE.deleteLabel}
          testID="wishlist-lapsed-delete"
          onPress={onDelete}
        />
      ) : (
        <IconButton
          icon="ellipsis-horizontal"
          label={`${WISH_MORE.name}, ${row.title}`}
          testID="wishlist-more"
          onPress={onMore}
        />
      )}
    </View>
  );
}

import { View } from "react-native";
import { useMarks } from "@/catalog/use-mark";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Crest, IconButton, Text } from "@/ui";
import { wishRowStyle } from "./wish-row-style";
import type { WishRowView } from "./wishlist-view-model";

type WishRowProps = {
  row: WishRowView;
  action: "more" | "delete";
  onMore: () => void;
  onDelete: () => void;
};

export function WishRow({ row, action, onMore, onDelete }: WishRowProps) {
  const style = wishRowStyle(useKitTheme());
  const crest = useMarks()(row.crestPath);

  return (
    <View style={style.row}>
      <View style={style.main} accessible accessibilityLabel={row.accessibilityLabel}>
        <Crest uri={crest.uri} headers={crest.headers} name={row.mark} size="md" />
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
        <IconButton
          variant="soft"
          icon="trash-outline"
          label={`${copy.wishlist.more.deleteLabel}, ${row.title}`}
          testID="wishlist-lapsed-delete"
          onPress={onDelete}
        />
      ) : (
        <IconButton
          icon="ellipsis-horizontal"
          label={`${copy.wishlist.more.name}, ${row.title}`}
          testID="wishlist-more"
          onPress={onMore}
        />
      )}
    </View>
  );
}

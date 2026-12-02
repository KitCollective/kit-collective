import { View } from "react-native";
import type { InboxRow } from "@/inbox/inbox-view-model";
import { threadRowStyle } from "@/inbox/thread-row-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, JerseyPhoto, Pressable, Text } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

export type ThreadRowProps = {
  row: InboxRow;
  selected?: boolean;
  /** The row's pictures, already resolved to full URLs. */
  avatarUri?: string | null;
  thumbUri?: string | null;
  imageHeaders?: Record<string, string>;
  onPress: () => void;
  testID?: string;
};

/**
 * One row of Indbakke. A `jerseyBids` row leads with the jersey and prints the highest amount; a
 * `bid` row and a `person` row lead with the Collector (a `bid` row prints the amount too).
 */
export function ThreadRow({
  row,
  selected = false,
  avatarUri,
  thumbUri,
  imageHeaders,
  onPress,
  testID,
}: ThreadRowProps) {
  const { largeText } = useLargeText();
  const style = threadRowStyle(useKitTheme(), { unread: row.unread, selected, largeText });
  const amount = row.amountLabel ? (
    <View style={style.amount}>
      <Text variant="seasonMd" numberOfLines={1}>
        {row.amountLabel}
      </Text>
    </View>
  ) : null;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={row.accessibilityLabel}
      accessibilityState={{ selected }}
    >
      <View style={style.row}>
        <View style={style.body}>
          {row.variant === "jerseyBids" ? (
            <View style={style.thumb}>
              <JerseyPhoto
                variant="thumb"
                source={thumbUri ? { uri: thumbUri, headers: imageHeaders } : undefined}
              />
            </View>
          ) : (
            <Avatar
              name={row.initial}
              label={copy.inbox.photoOf(row.handle)}
              uri={avatarUri}
              headers={imageHeaders}
            />
          )}
          <View style={style.main}>
            <View style={style.topLine}>
              <View style={style.handle}>
                <Text variant="label" numberOfLines={1}>
                  {row.title}
                </Text>
              </View>
              {row.timeLabel ? (
                <Text variant="caption" color="contentSecondary">
                  {row.timeLabel}
                </Text>
              ) : null}
            </View>
            <Text variant="caption" color={style.snippetColor} numberOfLines={1}>
              {row.snippet}
            </Text>
            {largeText ? amount : null}
          </View>
          {largeText ? null : amount}
          {row.unread ? (
            <View
              testID={testID ? `${testID}-unread` : undefined}
              style={style.dot}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

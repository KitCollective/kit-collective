import { View } from "react-native";
import type { InboxRow } from "@/inbox/inbox-view-model";
import { threadRowStyle } from "@/inbox/thread-row-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, JerseyPhoto, Pressable, Text } from "@/ui";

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
 * One row of Indbakke. A `bid` row leads with the jersey and prints the amount; a `person` row
 * leads with the Collector and shows what was said last.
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
  const style = threadRowStyle(useKitTheme(), { unread: row.unread, selected });

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={row.accessibilityLabel}
      accessibilityState={{ selected }}
    >
      <View style={style.row}>
        <View style={style.body}>
          {row.variant === "bid" ? (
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
                  {row.handle}
                </Text>
              </View>
              <Text variant="caption" color="contentSecondary">
                {row.timeLabel}
              </Text>
            </View>
            {row.jerseyLine ? (
              <Text variant="caption" color="contentSecondary" numberOfLines={1}>
                {row.jerseyLine}
              </Text>
            ) : (
              <Text variant="caption" color={style.snippetColor} numberOfLines={1}>
                {row.snippet}
              </Text>
            )}
          </View>
          {row.amountLabel ? (
            <View style={style.amount}>
              <Text variant="seasonSm" numberOfLines={1}>
                {row.amountLabel}
              </Text>
            </View>
          ) : null}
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

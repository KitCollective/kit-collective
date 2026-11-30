import { View } from "react-native";
import { conversationMoreSheetsStyle } from "@/inbox/conversation-more-sheets-style";
import type { ConversationConfirmCopy, ConversationMore } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy as appCopy } from "@/locales";
import { Avatar, Button, Icon, ListRow, Pressable, Sheet, Text } from "@/ui";

type ConversationMoreSheetProps = {
  visible: boolean;
  more: ConversationMore;
  onDismiss: () => void;
  onModalHide: () => void;
  onOpenProfile: () => void;
  onReport: () => void;
  onBlock: () => void;
  onDelete: () => void;
};

/** More: the Collector's profile row, Rapportér, Blokér, Slet samtale and what they mean. */
export function ConversationMoreSheet({
  visible,
  more,
  onDismiss,
  onModalHide,
  onOpenProfile,
  onReport,
  onBlock,
  onDelete,
}: ConversationMoreSheetProps) {
  const style = conversationMoreSheetsStyle(useKitTheme());
  const { handle, meta } = more.profile;

  return (
    <Sheet
      visible={visible}
      title={appCopy.inbox.more.title}
      dismissLabel={appCopy.inbox.more.close}
      onDismiss={onDismiss}
      onModalHide={onModalHide}
      testID="conversation-more-sheet"
    >
      <View style={style.rows}>
        <Pressable
          testID="conversation-more-profile"
          accessibilityLabel={`${handle}, ${meta}`}
          onPress={onOpenProfile}
        >
          <View style={style.profile}>
            <Avatar name={handle} label={handle} />
            <View style={style.profileText}>
              <Text variant="label" numberOfLines={1}>
                {handle}
              </Text>
              <Text variant="caption" color="contentSecondary">
                {meta}
              </Text>
            </View>
            <Icon name="chevron-forward" size="sm" color="contentSecondary" />
          </View>
        </Pressable>
        <ListRow
          variant="link"
          title={more.rows.report.title}
          onPress={onReport}
          testID="conversation-more-report"
        />
        <ListRow
          variant="link"
          title={more.rows.block.title}
          onPress={onBlock}
          testID="conversation-more-block"
        />
        <ListRow
          variant="destructive"
          title={more.rows.delete.title}
          onPress={onDelete}
          testID="conversation-more-delete"
        />
      </View>
      <View style={style.footer}>
        <Text variant="caption" color="contentSecondary">
          {more.caption}
        </Text>
      </View>
    </Sheet>
  );
}

/** Blokér and Slet samtale each ask here first. */
export function ConversationConfirmSheet({
  visible,
  copy,
  loading,
  onConfirm,
  onDismiss,
}: {
  visible: boolean;
  copy: ConversationConfirmCopy;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={copy.title}
      sentence={copy.consequence}
      dismissLabel={appCopy.inbox.more.close}
      onDismiss={onDismiss}
    >
      <Button
        variant="destructive"
        label={copy.confirmLabel}
        loading={loading}
        testID="conversation-confirm-submit"
        onPress={onConfirm}
      />
      <Button variant="text" label={appCopy.inbox.more.cancel} onPress={onDismiss} />
    </Sheet>
  );
}

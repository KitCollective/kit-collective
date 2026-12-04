import { ActivityIndicator, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { conversationViewStyle } from "@/inbox/conversation-view-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, IconButton, Text } from "@/ui";

type ConversationHeaderProps = {
  handle: string;
  onBack: () => void;
  /** Without it the header has no More (a thread that does not exist yet has nothing to report, block or delete). */
  onMore?: () => void;
};

/** Back, the Collector's initial and Handle, and More. */
export function ConversationHeader({ handle, onBack, onMore }: ConversationHeaderProps) {
  const style = conversationViewStyle(useKitTheme());
  const insets = useSafeAreaInsets();

  return (
    <View
      testID="conversation-header"
      style={[style.header, { paddingTop: insets.top + style.headerTop }]}
    >
      <IconButton
        variant="soft"
        icon="chevron-back"
        label={copy.inbox.chrome.back}
        onPress={onBack}
        testID="conversation-back"
      />
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Avatar name={handle} label={handle} size="sm" />
      </View>
      <View style={style.headerHandle}>
        <Text variant="label" numberOfLines={1} accessibilityRole="header">
          {handle}
        </Text>
      </View>
      {onMore ? (
        <IconButton
          testID="conversation-more"
          label={copy.inbox.chrome.more}
          icon="ellipsis-horizontal"
          onPress={onMore}
        />
      ) : null}
    </View>
  );
}

/** A thread on its way, or one that could not be fetched: back stays on the header's row. */
export function ConversationStatus({
  message,
  onBack,
}: {
  /** Null while loading. */
  message: string | null;
  onBack: () => void;
}) {
  const style = conversationViewStyle(useKitTheme());
  const insets = useSafeAreaInsets();

  return (
    <View style={style.container}>
      <View style={[style.statusHeader, { paddingTop: insets.top + style.headerTop }]}>
        <IconButton
          variant="soft"
          icon="chevron-back"
          label={copy.inbox.chrome.back}
          onPress={onBack}
          testID="conversation-back"
        />
      </View>
      <View style={style.centered}>
        {message ? (
          <Text variant="body" color="contentSecondary" align="center">
            {message}
          </Text>
        ) : (
          <ActivityIndicator color={style.spinnerColor} />
        )}
      </View>
    </View>
  );
}

/** What went wrong, said right above the composer. */
export function ConversationError({ message }: { message: string }) {
  const style = conversationViewStyle(useKitTheme());

  return (
    <View testID="conversation-error" style={style.error} accessibilityLiveRegion="polite">
      <Text variant="caption" color="danger" align="center" accessibilityRole="alert">
        {message}
      </Text>
    </View>
  );
}

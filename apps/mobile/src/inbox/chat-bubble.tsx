import type { CollectionConversationMessage } from "@kit/api-contract";
import { Image, View } from "react-native";
import { chatBubbleStyle } from "@/inbox/chat-bubble-style";
import { useKitTheme } from "@/kit-theme";
import { copy, localeTag } from "@/locales";
import { Text } from "@/ui";

type ChatBubbleProps = {
  message: CollectionConversationMessage;
  imageHeaders?: Record<string, string>;
};

function formatBubbleTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(localeTag(), { hour: "2-digit", minute: "2-digit" });
}

/** One message: theirs to the left and quiet, mine to the right and dark, the time below. */
export function ChatBubble({ message, imageHeaders }: ChatBubbleProps) {
  const outgoing = message.role === "outgoing";
  const style = chatBubbleStyle(useKitTheme(), { role: outgoing ? "outgoing" : "incoming" });
  const timeLabel = formatBubbleTime(message.createdAt);
  const words = copy.inbox.bubble;
  const name = message.text ?? (message.imageUrl ? words.image : words.message);
  const spoken = outgoing ? words.sent(name, timeLabel) : words.received(name, timeLabel);

  return (
    <View style={style.row} accessibilityLabel={spoken}>
      <View style={style.bubble}>
        {message.imageUrl ? (
          <Image
            source={{ uri: message.imageUrl, headers: imageHeaders }}
            style={style.image}
            accessibilityLabel={message.text ?? words.image}
          />
        ) : null}
        {message.text ? (
          <Text variant="body" color={style.textColor}>
            {message.text}
          </Text>
        ) : null}
      </View>
      <Text variant="caption" color="contentSecondary">
        {timeLabel}
      </Text>
    </View>
  );
}

import type { CollectionConversationMessage } from "@kit/api-contract";
import { Image, View } from "react-native";
import { chatBubbleStyle } from "@/inbox/chat-bubble-style";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";

type ChatBubbleProps = {
  message: CollectionConversationMessage;
  imageHeaders?: Record<string, string>;
};

function formatBubbleTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
}

/** One message: theirs to the left and quiet, mine to the right and dark, the time below. */
export function ChatBubble({ message, imageHeaders }: ChatBubbleProps) {
  const outgoing = message.role === "outgoing";
  const style = chatBubbleStyle(useKitTheme(), { role: outgoing ? "outgoing" : "incoming" });
  const timeLabel = formatBubbleTime(message.createdAt);
  const name = message.text ?? (message.imageUrl ? "Billede" : "Besked");

  return (
    <View
      style={style.row}
      accessibilityLabel={`${name}, ${timeLabel}, ${outgoing ? "sendt" : "modtaget"}`}
    >
      <View style={style.bubble}>
        {message.imageUrl ? (
          <Image
            source={{ uri: message.imageUrl, headers: imageHeaders }}
            style={style.image}
            accessibilityLabel={message.text ?? "Billede"}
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

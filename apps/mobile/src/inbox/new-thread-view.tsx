import type { CollectionConversationPeer } from "@kit/api-contract";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resolvePhotoUrl } from "@/api/collection";
import { sendPeerMessage } from "@/api/conversations";
import { resolvePeerAvatarUrl } from "@/api/peer-profile";
import { useAuth } from "@/auth/AuthProvider";
import { ConversationError, ConversationHeader } from "@/inbox/conversation-chrome";
import { conversationViewStyle } from "@/inbox/conversation-view-style";
import { MessageComposer } from "@/inbox/message-composer";
import { pickMessageImage } from "@/inbox/pick-message-image";
import { sendMessage } from "@/inbox/thread-actions";
import { type JerseyReference, sendMessageBody, threadStart } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, Text } from "@/ui";

type NewThreadViewProps = {
  peer: CollectionConversationPeer;
  /** The jersey the thread was opened from; sent with the first message unless dismissed. */
  reference?: JerseyReference | null;
  onBack: () => void;
  /** The first message was sent: the API created the Conversation. */
  onSent: (conversationId: string) => void;
};

/**
 * The thread with a Collector who has no Conversation with this Collector yet (docs/design-system.md
 * → Conversation, composition 5 and "Starting a conversation without a bid"): the header, the
 * thread start (a centred 64px Avatar or initial, the Handle, city · n trøjer) and the Message
 * composer. Nothing exists until the first message is sent.
 */
export function NewThreadView({
  peer,
  reference: initialReference = null,
  onBack,
  onSent,
}: NewThreadViewProps) {
  const { accessToken } = useAuth();
  const style = conversationViewStyle(useKitTheme());
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [pendingImageBase64, setPendingImageBase64] = useState<string | null>(null);
  const [reference, setReference] = useState<JerseyReference | null>(initialReference);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useMemo(() => threadStart(peer), [peer]);
  const imageHeaders = useMemo(
    () => (accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined),
    [accessToken],
  );

  const handleAttach = async () => {
    const base64 = await pickMessageImage();
    if (base64) {
      setPendingImageBase64(base64);
    }
  };

  const handleSend = async () => {
    if (!accessToken || sending) {
      return;
    }
    const body = sendMessageBody({ text: draft, imageBase64: pendingImageBase64, reference });
    if (!body.text && !body.contentBase64) {
      return;
    }

    setSending(true);
    setError(null);
    let conversationId = "";
    const result = await sendMessage(async () => {
      conversationId = (await sendPeerMessage(accessToken, peer.peerId, body)).conversationId;
    });
    if (result.sent) {
      onSent(conversationId);
    } else {
      setError(result.error);
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      testID="new-thread"
      style={style.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.top}
    >
      <ConversationHeader handle={start.handle} onBack={onBack} />

      <View testID="thread-start" style={style.start}>
        <Avatar
          name={start.handle}
          label={copy.inbox.photoOf(start.handle)}
          uri={resolvePeerAvatarUrl(start.avatarPath)}
          headers={start.avatarPath ? imageHeaders : undefined}
          size="lg"
        />
        <Text variant="title">{start.handle}</Text>
        <Text variant="caption" color="contentSecondary">
          {start.meta}
        </Text>
      </View>

      {error ? <ConversationError message={error} /> : null}

      <MessageComposer
        value={draft}
        onChangeText={setDraft}
        reference={reference}
        referenceThumbUri={
          reference?.thumbPath ? resolvePhotoUrl(reference.thumbPath, "grid") : null
        }
        referenceImageHeaders={imageHeaders}
        onDismissReference={() => setReference(null)}
        onAttach={() => void handleAttach()}
        onSend={() => void handleSend()}
        disabledSend={sending || (!draft.trim() && !pendingImageBase64)}
        pendingImage={Boolean(pendingImageBase64)}
      />
    </KeyboardAvoidingView>
  );
}

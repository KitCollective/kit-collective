import type { CollectionConversationDetail, CollectionConversationPeer } from "@kit/api-contract";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { respondBid } from "@/api/bidding";
import { resolvePhotoUrl } from "@/api/collection";
import {
  blockConversation,
  fetchConversation,
  fetchConversationPeer,
  hideConversation,
  reportConversation,
  resolveConversationPhotoUrl,
  sendConversationMessage,
} from "@/api/conversations";
import { useAuth } from "@/auth/AuthProvider";
import { Appear } from "@/inbox/appear";
import { BidCard } from "@/inbox/bid-card";
import { ChatBubble } from "@/inbox/chat-bubble";
import {
  ConversationError,
  ConversationHeader,
  ConversationStatus,
} from "@/inbox/conversation-chrome";
import { ConversationConfirmSheet, ConversationMoreSheet } from "@/inbox/conversation-more-sheets";
import { conversationViewStyle } from "@/inbox/conversation-view-style";
import { JerseyReferenceRow } from "@/inbox/jersey-reference-row";
import { MessageComposer } from "@/inbox/message-composer";
import { pickMessageImage } from "@/inbox/pick-message-image";
import { answerBid, type BidDecision, sendMessage, withBidStatus } from "@/inbox/thread-actions";
import { isNearEnd, opensAtNewest } from "@/inbox/thread-scroll";
import {
  conversationMore,
  type JerseyReference,
  sendMessageBody,
  threadItemIndex,
  threadItems,
} from "@/inbox/thread-view-model";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Banner, Text } from "@/ui";

type ConversationViewProps = {
  conversationId: string;
  onBack: () => void;
  onConversationOpened?: () => void;
  /** After Blokér or Slet samtale ran; the Collector goes back to Indbakke. Defaults to `onBack`. */
  onConversationHidden?: () => void;
  /** A message to open the thread at (a waiting Indbakke row passes its Bud); without it the thread opens at its top. */
  focusMessageId?: string | null;
  /** The jersey the thread was opened from: shown above the field until dismissed, sent with the first message, then gone. */
  reference?: JerseyReference | null;
};

type MoreAction = "profile" | "report" | "block" | "delete";
type ConfirmKind = "block" | "delete";

export function ConversationView({
  conversationId,
  onBack,
  onConversationOpened,
  onConversationHidden,
  focusMessageId = null,
  reference: initialReference = null,
}: ConversationViewProps) {
  const { accessToken } = useAuth();
  const theme = useKitTheme();
  const style = conversationViewStyle(theme);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [detail, setDetail] = useState<CollectionConversationDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [pendingImageBase64, setPendingImageBase64] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<{ id: string; text: string } | null>(null);
  // Dismissed by the Collector, or gone after the first message that carried it.
  const [reference, setReference] = useState<JerseyReference | null>(initialReference);
  // The Bud answered in this visit, and the lines that were there before: what is new moves in.
  const [answered, setAnswered] = useState<{ bidId: string; known: Set<string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [peer, setPeer] = useState<CollectionConversationPeer | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Kept while the confirm Sheet animates out, so its copy does not change under the collector.
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>("delete");
  const [confirming, setConfirming] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const pendingMoreAction = useRef<MoreAction | null>(null);
  const listRef = useRef<FlatList>(null);
  // The thread scrolls to the focused message once per (conversation, message), not on every reload.
  const focusRequest = useRef<{ key: string; scrolled: boolean }>({ key: "", scrolled: false });

  // True while the newest message should stay in view as rows are measured and arrive.
  const followsNewest = useRef(true);
  const showNewest = () => {
    if (followsNewest.current) {
      // Next frame: asked for during the layout pass, the native list drops the scroll.
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: false }));
    }
  };
  const readScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    followsNewest.current = isNearEnd(event.nativeEvent);
  };

  const imageHeaders = useMemo(
    () => (accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined),
    [accessToken],
  );

  const loadConversation = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetchConversation(accessToken, conversationId);
      setDetail(response);
      onConversationOpened?.();
    } catch {
      setError(copy.inbox.conversation.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [accessToken, conversationId, onConversationOpened]);

  // On focus, not only on mount: a Bud sent from Send nyt bud shows when the thread is back.
  useFocusEffect(
    useCallback(() => {
      void loadConversation();
    }, [loadConversation]),
  );

  const items = useMemo(() => (detail ? threadItems(detail) : []), [detail]);
  const more = useMemo(() => (peer ? conversationMore(peer) : null), [peer]);

  useEffect(() => {
    const key = `${conversationId}:${focusMessageId}`;
    // A mounted view whose conversationId or focusMessageId prop changes starts over and scrolls to the new message.
    if (focusRequest.current.key !== key) {
      focusRequest.current = { key, scrolled: false };
    }
    if (items.length > 0 && !focusRequest.current.scrolled) {
      followsNewest.current = opensAtNewest(items, focusMessageId);
    }
    const index = threadItemIndex(items, focusMessageId);
    if (index === null || focusRequest.current.scrolled) {
      return;
    }
    focusRequest.current.scrolled = true;
    listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0.3 });
  }, [items, focusMessageId, conversationId]);

  // The peer is fetched once; a failure here only matters when More is tapped.
  useEffect(() => {
    if (!accessToken) {
      return;
    }
    let cancelled = false;
    fetchConversationPeer(accessToken, conversationId)
      .then((response) => {
        if (!cancelled) {
          setPeer(response);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accessToken, conversationId]);

  const handleOpenMore = async () => {
    setMoreError(null);
    if (peer) {
      setMoreOpen(true);
      return;
    }
    if (!accessToken) {
      return;
    }
    try {
      setPeer(await fetchConversationPeer(accessToken, conversationId));
      setMoreOpen(true);
    } catch {
      setMoreError(copy.inbox.more.failure);
    }
  };

  const hideThread = onConversationHidden ?? onBack;

  const runConfirmed = async () => {
    if (!accessToken) {
      return;
    }
    setConfirming(true);
    try {
      if (confirmKind === "block") {
        await blockConversation(accessToken, conversationId);
      } else {
        await hideConversation(accessToken, conversationId);
      }
      setConfirmOpen(false);
      hideThread();
    } catch {
      setConfirmOpen(false);
      setMoreError(copy.inbox.more.failure);
    } finally {
      setConfirming(false);
    }
  };

  const runReport = async () => {
    if (!accessToken || !more) {
      return;
    }
    try {
      await reportConversation(accessToken, conversationId);
      // Only an `error` Toast config exists, so this renders the library's default chrome (design gap).
      Toast.show({ type: "success", position: "bottom", text1: more.reportedToast });
    } catch {
      setMoreError(copy.inbox.more.failure);
    }
  };

  // The More Sheet closes first; on iOS the next surface (profile push, confirm Sheet, Toast)
  // waits for Modal.onDismiss so Sheets never nest or layer over a closing Modal.
  const runPendingMoreAction = () => {
    const next = pendingMoreAction.current;
    pendingMoreAction.current = null;
    if (next === "profile" && more) {
      // SAFETY: the view-model builds only routes that exist under app/(tabs).
      router.push(more.profile.href as Href);
    } else if (next === "report") {
      void runReport();
    } else if (next === "block" || next === "delete") {
      setConfirmKind(next);
      setConfirmOpen(true);
    }
  };

  const chooseMoreAction = (action: MoreAction) => {
    setMoreOpen(false);
    pendingMoreAction.current = action;
    if (Platform.OS !== "ios") {
      runPendingMoreAction();
    }
  };

  const handleAttach = async () => {
    const base64 = await pickMessageImage();
    if (base64) {
      setPendingImageBase64(base64);
    }
  };

  const handleSend = async () => {
    if (!accessToken || !detail) {
      return;
    }

    const trimmed = draft.trim();
    if (!trimmed && !pendingImageBase64) {
      return;
    }

    setSending(true);
    setError(null);
    const result = await sendMessage(() =>
      sendConversationMessage(
        accessToken,
        conversationId,
        sendMessageBody({
          text: trimmed,
          imageBase64: pendingImageBase64,
          replyToMessageId: replyTo?.id,
          reference,
        }),
      ),
    );
    if (result.sent) {
      followsNewest.current = true;
      setDraft("");
      setPendingImageBase64(null);
      setReplyTo(null);
      setReference(null);
      await loadConversation();
    } else {
      setError(result.error);
    }
    setSending(false);
  };

  const handleRespondBid = async (messageId: string, decision: BidDecision) => {
    if (!accessToken) {
      return;
    }

    setError(null);
    setAnswered({ bidId: messageId, known: new Set(items.map((item) => item.id)) });
    const stands = await answerBid(decision, {
      send: () => respondBid(accessToken, conversationId, messageId, decision),
      show: (status) =>
        setDetail((current) => current && withBidStatus(current, messageId, status)),
    });
    if (!stands) {
      setError(copy.inbox.conversation.bidAnswerFailure);
      return;
    }
    if (decision === "accept") {
      performHaptic(theme, "success");
    }
    // The server writes the system line.
    await loadConversation();
  };

  if (!detail) {
    return (
      <ConversationStatus
        message={loading ? null : (error ?? copy.inbox.conversation.notFound)}
        onBack={onBack}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={style.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.top}
    >
      <ConversationHeader
        handle={detail.peerHandle}
        onBack={onBack}
        onMore={() => void handleOpenMore()}
      />

      {moreError ? (
        <View testID="conversation-more-error">
          <Banner variant="error" title={moreError} />
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        data={items}
        onContentSizeChange={showNewest}
        onLayout={showNewest}
        onScrollEndDrag={readScroll}
        onMomentumScrollEnd={readScroll}
        // Rows differ in height; when the target is not measured yet, jump near it and try again.
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
          setTimeout(() => {
            listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0.3 });
          }, 100);
        }}
        keyExtractor={(item) => item.id}
        contentContainerStyle={style.column}
        renderItem={({ item }) => {
          if (item.type === "date") {
            return (
              <View style={style.date}>
                <Text variant="caption" color="contentSecondary" align="center">
                  {item.label}
                </Text>
              </View>
            );
          }

          if (item.type === "system") {
            return (
              <Appear active={answered !== null && !answered.known.has(item.id)} rise>
                <View style={style.systemLine}>
                  <Text
                    testID="thread-system-line"
                    variant="caption"
                    color="contentSecondary"
                    align="center"
                  >
                    {item.text}
                  </Text>
                </View>
              </Appear>
            );
          }

          if (item.type === "bid") {
            const incomingPending = item.card.actions === "answer";
            const thumbPath = item.card.jersey?.thumbPath;
            return (
              <View style={style.card}>
                <BidCard
                  card={item.card}
                  messageId={item.id}
                  thumbUri={thumbPath ? resolvePhotoUrl(thumbPath, "grid") : null}
                  imageHeaders={imageHeaders}
                  justAnswered={answered?.bidId === item.id}
                  incomingPending={incomingPending}
                  onAccept={
                    incomingPending ? () => void handleRespondBid(item.id, "accept") : undefined
                  }
                  onDecline={
                    incomingPending ? () => void handleRespondBid(item.id, "decline") : undefined
                  }
                  // SAFETY: the view-model builds only routes that exist under app/(tabs).
                  onNavigate={(href) => router.push(href as Href)}
                />
              </View>
            );
          }

          const message = {
            ...item.message,
            imageUrl: item.message.imageUrl
              ? resolveConversationPhotoUrl(item.message.imageUrl)
              : undefined,
          };

          const itemReference = item.reference;
          return (
            <Pressable
              onLongPress={() => {
                if (message.text) {
                  setReplyTo({ id: message.id, text: message.text });
                }
              }}
            >
              {/*
                The lock has no slot for the jersey a message is about on the receiver's side
                (Chat bubble has none); the reference anatomy sits read-only above the bubble (design gap).
              */}
              {itemReference ? (
                <View
                  testID={`thread-message-reference-${item.id}`}
                  style={[
                    style.bubbleReference,
                    message.role === "outgoing" ? style.referenceOutgoing : style.referenceIncoming,
                  ]}
                >
                  <JerseyReferenceRow
                    caption={itemReference.caption}
                    label={itemReference.label}
                    thumbUri={
                      itemReference.thumbPath
                        ? resolvePhotoUrl(itemReference.thumbPath, "grid")
                        : null
                    }
                    imageHeaders={imageHeaders}
                  />
                </View>
              ) : null}
              <ChatBubble message={message} imageHeaders={imageHeaders} />
            </Pressable>
          );
        }}
      />

      {error ? <ConversationError message={error} /> : null}

      <MessageComposer
        value={draft}
        onChangeText={setDraft}
        replyTo={replyTo?.text}
        onDismissReply={() => setReplyTo(null)}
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

      {more ? (
        <>
          <ConversationMoreSheet
            visible={moreOpen}
            more={more}
            onDismiss={() => {
              pendingMoreAction.current = null;
              setMoreOpen(false);
            }}
            onModalHide={runPendingMoreAction}
            onOpenProfile={() => chooseMoreAction("profile")}
            onReport={() => chooseMoreAction("report")}
            onBlock={() => chooseMoreAction("block")}
            onDelete={() => chooseMoreAction("delete")}
          />
          <ConversationConfirmSheet
            visible={confirmOpen}
            copy={more.confirm[confirmKind]}
            loading={confirming}
            onConfirm={() => void runConfirmed()}
            onDismiss={() => setConfirmOpen(false)}
          />
        </>
      ) : null}
    </KeyboardAvoidingView>
  );
}

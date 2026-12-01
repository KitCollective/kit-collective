import type { CollectionConversations } from "@kit/api-contract";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { fetchConversations } from "@/api/conversations";
import { resolvePeerAvatarUrl } from "@/api/peer-profile";
import { useAuth } from "@/auth/AuthProvider";
import { ConversationView } from "@/components/conversation-view";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useInboxChrome } from "@/inbox/inbox-chrome";
import { InboxColumns, InboxEmpty, InboxList, InboxLoading, InboxNotice } from "@/inbox/inbox-list";
import { buildInbox, type InboxRow, inboxSections } from "@/inbox/inbox-view-model";
import { ThreadRow } from "@/inbox/thread-row";
import { formatThreadTime } from "@/inbox/thread-time";
import { copy } from "@/locales";
import { registerPlaceHome, useIsPlaceHomeLive } from "@/navigation/place-homes";
import { readPlaceOverview, writePlaceOverview } from "@/navigation/place-overview-cache";
import { PlacePagerScreen } from "@/navigation/place-pager-screen";
import { PLACE_HREFS } from "@/navigation/place-swipe";
import { usePlaceOverview } from "@/navigation/use-place-overview";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { EmptyState, Screen, ScreenHeader } from "@/ui";

const WIDE_BREAKPOINT = 1024;

const NO_INBOX: CollectionConversations = { waiting: [], conversations: [], unreadCount: 0 };

export default function InboxScreen() {
  return <PlacePagerScreen place="inbox" />;
}

function InboxHome() {
  const { accessToken } = useAuth();
  const router = useRouter();
  const insets = useStableSafeAreaInsets();
  const { setConversationVisible, refreshUnreadCount } = useInboxChrome();
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const tabBarPadding = tabBarContentInset(insets.bottom);
  const cachedInbox = usePlaceOverview("inbox");
  const isLive = useIsPlaceHomeLive("inbox");
  const [loading, setLoading] = useState(cachedInbox == null);
  const [inbox, setInbox] = useState<CollectionConversations>(cachedInbox ?? NO_INBOX);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  // Counts opens: every tap on a row mounts a fresh thread, so a waiting row scrolls to its Bud again.
  const [openCount, setOpenCount] = useState(0);
  const imageHeaders = useMemo(
    () => (accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined),
    [accessToken],
  );

  useEffect(() => {
    if (!cachedInbox) {
      return;
    }
    setInbox(cachedInbox);
    setLoading(false);
  }, [cachedInbox]);

  // One request feeds the screen: the Indbakke response holds both sections.
  const refreshInbox = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    const response = await fetchConversations(accessToken);
    setInbox(response);
    writePlaceOverview("inbox", response);
  }, [accessToken]);

  const loadInbox = useCallback(async () => {
    if (!accessToken) {
      return;
    }

    if (!readPlaceOverview("inbox")) {
      setLoading(true);
    }
    try {
      await refreshInbox();
    } finally {
      setLoading(false);
    }
  }, [accessToken, refreshInbox]);

  // Every time Indbakke comes into focus, so a bid answered in a thread on top of it is gone
  // from the row when the Collector comes back.
  useFocusEffect(
    useCallback(() => {
      if (isLive) {
        void loadInbox();
      }
    }, [isLive, loadInbox]),
  );

  useEffect(() => {
    if (!isWide) {
      setConversationVisible(false);
      return;
    }

    setConversationVisible(Boolean(selectedConversationId));
    return () => setConversationVisible(false);
  }, [isWide, selectedConversationId, setConversationVisible]);

  const handleConversationOpened = useCallback(async () => {
    await refreshInbox();
    await refreshUnreadCount();
  }, [refreshInbox, refreshUnreadCount]);

  // Blokér or Slet samtale ran: the pane goes back to "Vælg en samtale" and the row leaves the list.
  const handleConversationHidden = useCallback(async () => {
    setSelectedConversationId(null);
    setSelectedMessageId(null);
    await refreshInbox();
  }, [refreshInbox]);

  // A waiting row passes the Bud's message id; the thread opens at that Bud.
  const openConversation = (conversationId: string, messageId: string | null) => {
    if (isWide) {
      setSelectedConversationId(conversationId);
      setSelectedMessageId(messageId);
      setOpenCount((count) => count + 1);
      return;
    }
    router.push(
      messageId
        ? `/(tabs)/inbox/${conversationId}?messageId=${messageId}`
        : `/(tabs)/inbox/${conversationId}`,
    );
  };

  const view = useMemo(() => buildInbox(inbox, formatThreadTime), [inbox]);

  const sections = useMemo(() => inboxSections(view), [view]);

  const renderRow = (row: InboxRow) => (
    <ThreadRow
      row={row}
      selected={isWide && selectedConversationId === row.conversationId}
      avatarUri={row.avatarUrl ? resolvePeerAvatarUrl(row.avatarUrl) : null}
      thumbUri={row.thumbUrl ? resolvePhotoUrl(row.thumbUrl, "grid") : null}
      imageHeaders={imageHeaders}
      testID={`inbox-row-${row.key}`}
      onPress={() => {
        // A jersey's grouped row opens the bids on it; a deleted jersey has none to list.
        if (row.variant === "jerseyBids" && row.jerseyId) {
          router.push(`/(tabs)/inbox/jersey/${row.jerseyId}`);
          return;
        }
        openConversation(row.conversationId, row.messageId);
      }}
    />
  );

  const emptyState = (
    <InboxEmpty>
      <EmptyState
        title={copy.inbox.empty.title}
        body={copy.inbox.empty.body}
        action={{
          label: copy.inbox.empty.find,
          testID: "inbox-empty-find",
          onPress: () => router.navigate(PLACE_HREFS.search),
        }}
        secondary={{
          label: copy.inbox.empty.openForBid,
          testID: "inbox-empty-open-for-bid",
          onPress: () => router.navigate(PLACE_HREFS.collection),
        }}
      />
    </InboxEmpty>
  );

  const list = view.empty ? (
    emptyState
  ) : (
    <InboxList sections={sections} bottomInset={tabBarPadding} renderRow={renderRow} />
  );

  const listPanel = (
    <Screen>
      <ScreenHeader title={copy.inbox.title} />
      {loading ? <InboxLoading /> : list}
    </Screen>
  );

  if (isWide) {
    return (
      <InboxColumns
        list={listPanel}
        detail={
          selectedConversationId ? (
            <ConversationView
              key={`${selectedConversationId}:${openCount}`}
              conversationId={selectedConversationId}
              focusMessageId={selectedMessageId}
              onBack={() => setSelectedConversationId(null)}
              onConversationOpened={() => void handleConversationOpened()}
              onConversationHidden={() => void handleConversationHidden()}
            />
          ) : (
            <Screen>
              <InboxNotice
                title={copy.inbox.pickConversation.title}
                body={copy.inbox.pickConversation.body}
              />
            </Screen>
          )
        }
      />
    );
  }

  return listPanel;
}

registerPlaceHome("inbox", InboxHome);

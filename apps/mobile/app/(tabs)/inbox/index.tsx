import type { CollectionConversations } from "@kit/api-contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { fetchConversations } from "@/api/conversations";
import { resolvePeerAvatarUrl } from "@/api/peer-profile";
import { useAuth } from "@/auth/AuthProvider";
import { ConversationView } from "@/components/conversation-view";
import { tabBarContentInset } from "@/components/tab-bar-metrics";
import { useInboxChrome } from "@/inbox/inbox-chrome";
import { filterInboxByJersey } from "@/inbox/inbox-jersey-filter";
import { InboxJerseyFilterChip } from "@/inbox/inbox-jersey-filter-chip";
import { InboxColumns, InboxEmpty, InboxList, InboxLoading, InboxNotice } from "@/inbox/inbox-list";
import { buildInbox, type InboxRow, inboxSections } from "@/inbox/inbox-view-model";
import { ThreadRow } from "@/inbox/thread-row";
import { formatThreadTime } from "@/inbox/thread-time";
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
  const { jerseyId: routeJerseyId } = useLocalSearchParams<{ jerseyId?: string }>();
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
  // The jersey this Indbakke is filtered to (the own jersey detail's bid row). PlacePager also
  // renders this home as a neighbour page, so only the live copy reads the route param; it keeps
  // the value while blurred (a thread on top of Indbakke must not flash the unfiltered lists).
  const [jerseyFilterId, setJerseyFilterId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!isLive) {
      return;
    }
    setJerseyFilterId(routeJerseyId ?? null);
  }, [isLive, routeJerseyId]);

  useEffect(() => {
    if (!isLive) {
      return;
    }
    void loadInbox();
  }, [isLive, loadInbox]);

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

  const filtered = useMemo(
    () => filterInboxByJersey(inbox, jerseyFilterId),
    [inbox, jerseyFilterId],
  );
  const view = useMemo(() => buildInbox(filtered, formatThreadTime), [filtered]);
  const filterActive = jerseyFilterId !== null;

  const sections = useMemo(() => inboxSections(view), [view]);

  const renderRow = (row: InboxRow) => (
    <ThreadRow
      row={row}
      selected={isWide && selectedConversationId === row.conversationId}
      avatarUri={row.avatarUrl ? resolvePeerAvatarUrl(row.avatarUrl) : null}
      thumbUri={row.thumbUrl ? resolvePhotoUrl(row.thumbUrl, "grid") : null}
      imageHeaders={imageHeaders}
      testID={`inbox-row-${row.key}`}
      onPress={() => openConversation(row.conversationId, row.messageId)}
    />
  );

  const emptyState = filterActive ? (
    <InboxNotice title="Ingen bud om trøjen" body="Der er ingen bud om denne trøje lige nu." />
  ) : (
    <InboxEmpty>
      <EmptyState
        title="Ingen samtaler endnu"
        body="En samtale starter med et bud eller en besked."
        action={{
          label: "Find trøjer",
          testID: "inbox-empty-find",
          onPress: () => router.navigate(PLACE_HREFS.search),
        }}
        secondary={{
          label: "Åbn for bud",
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
      <ScreenHeader title="Indbakke" />
      {filterActive ? (
        <InboxJerseyFilterChip
          kitLine={filtered.kitLine}
          onClear={() => router.setParams({ jerseyId: undefined })}
        />
      ) : null}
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
                title="Vælg en samtale"
                body="Tråde vises her, når du vælger en fra listen."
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

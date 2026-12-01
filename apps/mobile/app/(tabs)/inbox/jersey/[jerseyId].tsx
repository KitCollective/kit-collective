import type { CollectionConversations } from "@kit/api-contract";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { ScrollView, View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { fetchConversations } from "@/api/conversations";
import { useAuth } from "@/auth/AuthProvider";
import { inboxListStyle } from "@/inbox/inbox-list-style";
import { buildJerseyBids } from "@/inbox/inbox-view-model";
import { ThreadRow } from "@/inbox/thread-row";
import { formatThreadTime } from "@/inbox/thread-time";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { SearchFailureBanner, SearchLoading } from "@/search/search-states";
import { SendBidSummaryRow } from "@/search/send-bid-parts";
import { useSearchLoad } from "@/search/use-search-load";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { DrillHeader, Screen, Text } from "@/ui";

/** Indbakke: the bids waiting on one jersey, highest first. A tap opens that Collector's thread. */
export default function JerseyBidsScreen() {
  const { jerseyId } = useLocalSearchParams<{ jerseyId: string }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const insets = useStableSafeAreaInsets();
  const style = inboxListStyle(useKitTheme());

  const load = useCallback(
    (): Promise<CollectionConversations> => fetchConversations(accessToken ?? ""),
    [accessToken],
  );
  const { value, failure, reload } = useSearchLoad(load, Boolean(accessToken));

  // Back from a thread where a bid was answered: fetch again, so the list is as the API has it.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reload();
    }, [reload]),
  );

  const view = useMemo(
    () => (value && jerseyId ? buildJerseyBids(value.waiting, jerseyId, formatThreadTime) : null),
    [value, jerseyId],
  );

  // The last bid was answered: there is nothing left to list, so go back to Indbakke.
  useEffect(() => {
    if (value && !view) {
      router.back();
    }
  }, [value, view, router]);

  const imageHeaders = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <Screen testID="jersey-bids">
      <DrillHeader
        title={copy.inbox.jerseyBids.title}
        backLabel={copy.inbox.jerseyBids.back}
        onBack={() => router.back()}
      />
      {view ? (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom }}>
          <SendBidSummaryRow
            summary={view.summary}
            photo={
              view.thumbUrl
                ? { uri: resolvePhotoUrl(view.thumbUrl, "grid"), headers: imageHeaders }
                : undefined
            }
          />
          <View testID="jersey-bids-heading" accessibilityRole="header" style={style.heading}>
            <Text variant="heading">{view.heading}</Text>
          </View>
          {view.rows.map((row) => (
            <ThreadRow
              key={row.key}
              row={row}
              testID={`jersey-bid-${row.key}`}
              onPress={() =>
                router.push(`/(tabs)/inbox/${row.conversationId}?messageId=${row.messageId}`)
              }
            />
          ))}
        </ScrollView>
      ) : failure && !value ? (
        <SearchFailureBanner
          failure={failure}
          onRetry={reload}
          title={copy.inbox.jerseyBids.loadFailed}
        />
      ) : (
        <SearchLoading />
      )}
    </Screen>
  );
}

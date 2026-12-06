import { useFocusEffect, useGlobalSearchParams, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useCallback, useEffect, useState } from "react";
import { DynamicColorIOS, Platform } from "react-native";
import { fetchConversations } from "@/api/conversations";
import { fetchWishlistUnseenCount } from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { tabBarIcons } from "@/components/tab-bar-icon";
import { InboxChromeProvider } from "@/inbox/inbox-chrome";
import { buildTheme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import "@/navigation/place-home-warmup";
import { clearPlaceOverviews } from "@/navigation/place-overview-cache";
import {
  prefetchPlaceOverviews,
  resetPlaceOverviewPrefetch,
} from "@/navigation/place-overview-prefetch";
import { type PlaceId, placeTabIntercepted } from "@/navigation/place-swipe";
import { PlaceSwipeProvider, usePlaceSwipe } from "@/navigation/place-swipe-context";
import { tabBarHidden } from "@/navigation/tab-bar-visibility";
import { useAppearanceOptional } from "@/theme/appearance";
import { WishlistBadgeProvider } from "@/wishlist/wishlist-badge";

/**
 * Bottom navigation (docs/design-system.md → Tab bar, revision 2026-12-03). Five
 * native tabs so iOS 26 renders the system Liquid Glass bar. Order: Søg, Indbakke,
 * Samling (center, Skjoldet), Ønsker, Profil — the same order as the swipe row
 * (`PLACE_ORDER`). Icons only: each label is hidden but stays the tab's Danish
 * accessibility name. Capture is not a tab — it is the header action on Samling.
 *
 * A tap on another tab while a place home is shown is held back from the
 * native switch (`disabled`, iOS `preventNativeSelection`) and handed to that
 * home's pager, which slides like a swipe and then navigates (revision
 * 2026-12-03, rule 4). The tab already shown is never held back.
 */
export default function TabsLayout() {
  const { accessToken } = useAuth();
  const appearance = useAppearanceOptional();
  const segments: readonly string[] = useSegments();
  const params = useGlobalSearchParams<{ shelf?: string }>();
  const [unreadCount, setUnreadCount] = useState(0);
  const [wishlistUnseenCount, setWishlistUnseenCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    if (!accessToken) {
      setUnreadCount(0);
      return;
    }

    try {
      const response = await fetchConversations(accessToken);
      setUnreadCount(response.unreadCount);
    } catch {
      setUnreadCount(0);
    }
  }, [accessToken]);

  const refreshWishlistUnseenCount = useCallback(async () => {
    if (!accessToken) {
      setWishlistUnseenCount(0);
      return;
    }

    try {
      setWishlistUnseenCount(await fetchWishlistUnseenCount(accessToken));
    } catch {
      setWishlistUnseenCount(0);
    }
  }, [accessToken]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadCount();
      void refreshWishlistUnseenCount();
    }, [refreshUnreadCount, refreshWishlistUnseenCount]),
  );

  useEffect(() => {
    if (!accessToken) {
      clearPlaceOverviews();
      resetPlaceOverviewPrefetch();
      return;
    }
    void prefetchPlaceOverviews(accessToken);
  }, [accessToken]);

  // Liquid Glass has no JS color-scheme callback, so iOS resolves each token
  // natively via DynamicColor; Android takes the already-resolved token.
  const lightKit = buildTheme({ scheme: "light", reduceMotion: false }).color;
  const darkKit = buildTheme({ scheme: "dark", reduceMotion: false }).color;
  const resolvedKit = appearance?.effectiveScheme === "dark" ? darkKit : lightKit;
  const kitTabColor = (token: "canvas" | "contentPrimary" | "contentSecondary") =>
    Platform.OS === "ios"
      ? DynamicColorIOS({ light: lightKit[token], dark: darkKit[token] })
      : resolvedKit[token];
  const tabContentStyle = { backgroundColor: kitTabColor("canvas") };
  const tint = kitTabColor("contentPrimary");
  const label = kitTabColor("contentSecondary");

  return (
    <InboxChromeProvider refreshUnreadCount={refreshUnreadCount}>
      <WishlistBadgeProvider refreshUnseenCount={refreshWishlistUnseenCount}>
        <PlaceSwipeProvider>
          <PlaceTabs
            hidden={tabBarHidden(segments, params)}
            tint={tint}
            label={label}
            tabContentStyle={tabContentStyle}
            unreadCount={unreadCount}
            wishlistUnseenCount={wishlistUnseenCount}
          />
        </PlaceSwipeProvider>
      </WishlistBadgeProvider>
    </InboxChromeProvider>
  );
}

type PlaceTabsProps = {
  hidden: boolean;
  tint: ReturnType<typeof DynamicColorIOS> | string;
  label: ReturnType<typeof DynamicColorIOS> | string;
  tabContentStyle: { backgroundColor: ReturnType<typeof DynamicColorIOS> | string };
  unreadCount: number;
  wishlistUnseenCount: number;
};

function PlaceTabs({
  hidden,
  tint,
  label,
  tabContentStyle,
  unreadCount,
  wishlistUnseenCount,
}: PlaceTabsProps) {
  const { drivingPlace, driveTap } = usePlaceSwipe();
  const tapMotion = (place: PlaceId) => ({
    disabled: placeTabIntercepted(place, drivingPlace),
    listeners: {
      tabPress: (event: { data: { isPrevented: boolean } }) => {
        if (event.data.isPrevented) {
          driveTap(place);
        }
      },
    },
  });

  return (
    <NativeTabs hidden={hidden} tintColor={tint} labelStyle={{ color: label }}>
      <NativeTabs.Trigger
        name="search"
        {...tapMotion("search")}
        disableAutomaticContentInsets
        contentStyle={tabContentStyle}
      >
        <NativeTabs.Trigger.Label hidden>{copy.navigation.tabs.search}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.search} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="inbox"
        {...tapMotion("inbox")}
        disableAutomaticContentInsets
        contentStyle={tabContentStyle}
      >
        <NativeTabs.Trigger.Label hidden>{copy.navigation.tabs.inbox}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.inbox} />
        {unreadCount > 0 ? (
          <NativeTabs.Trigger.Badge>{String(unreadCount)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="collection"
        {...tapMotion("collection")}
        disableAutomaticContentInsets
        contentStyle={tabContentStyle}
      >
        <NativeTabs.Trigger.Label hidden>
          {copy.navigation.tabs.collection}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.collection} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="wishlist"
        {...tapMotion("wishlist")}
        disableAutomaticContentInsets
        contentStyle={tabContentStyle}
      >
        <NativeTabs.Trigger.Label hidden>{copy.navigation.tabs.wishlist}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.wishlist} />
        {wishlistUnseenCount > 0 ? (
          <NativeTabs.Trigger.Badge>{String(wishlistUnseenCount)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="profile"
        {...tapMotion("profile")}
        disableAutomaticContentInsets
        contentStyle={tabContentStyle}
      >
        <NativeTabs.Trigger.Label hidden>{copy.navigation.tabs.profile}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon renderingMode="template" src={tabBarIcons.profile} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

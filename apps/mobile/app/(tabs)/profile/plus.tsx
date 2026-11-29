import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking } from "react-native";
import Toast from "react-native-toast-message";
import { fetchWishlistEntries } from "@/api/wishlist";
import { useAuth } from "@/auth/AuthProvider";
import { restorePaywallPurchases } from "@/premium/paywall-offer";
import { DockedBody } from "@/profile/bottom-dock";
import { plusPage } from "@/profile/plus-page";
import { PROFILE_COPY } from "@/profile/profile-copy";
import { ProfileScroll } from "@/profile/profile-scroll";
import { PLUS_COPY } from "@/profile/settings-copy";
import { useLoaded } from "@/profile/use-loaded";
import { Button, DrillHeader, Inset, ListRow, Screen, Stack, Text } from "@/ui";

export default function PlusScreen() {
  const router = useRouter();
  const { accessToken, user, refreshUser, openPaywall } = useAuth();
  const [restoring, setRestoring] = useState(false);
  const entitlement = user?.entitlement ?? null;
  const live = entitlement?.live ?? false;

  const loadWishCount = useCallback(async () => {
    await refreshUser();
    if (!accessToken || !live) {
      return null;
    }
    return (await fetchWishlistEntries(accessToken)).entries.length;
  }, [accessToken, live, refreshUser]);
  const { state } = useLoaded(loadWishCount);

  const page = plusPage(entitlement, {
    wishCount: state.status === "ready" ? state.value : null,
  });
  const primary = page.primary;

  async function restore(token: string) {
    setRestoring(true);
    try {
      await restorePaywallPurchases(token);
      await refreshUser();
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: PLUS_COPY.restoreFailed });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Screen testID="profile-plus-screen">
      <DrillHeader
        title={PLUS_COPY.screen}
        backLabel={PROFILE_COPY.back}
        onBack={() => router.back()}
      />
      <DockedBody
        dock={
          <>
            {primary ? (
              <Button
                label={primary.label}
                onPress={() =>
                  void (primary.kind === "manage" ? Linking.openURL(primary.url) : openPaywall())
                }
                testID="plus-primary"
              />
            ) : null}
            {accessToken ? (
              <Button
                variant="text"
                label={PLUS_COPY.restore}
                onPress={() => void restore(accessToken)}
                loading={restoring}
                testID="plus-restore"
              />
            ) : null}
          </>
        }
      >
        <ProfileScroll>
          <Inset x="lg" y="lg">
            <Stack gap="sm">
              <Text variant="screenTitle" accessibilityRole="header">
                {page.title}
              </Text>
              {page.sentence ? (
                <Text variant="body" color="contentSecondary">
                  {page.sentence}
                </Text>
              ) : null}
            </Stack>
          </Inset>
          <ListRow variant="status" title={PLUS_COPY.wishes} status={page.wishes} />
          <ListRow variant="status" title={PLUS_COPY.recognition} status={page.recognition} />
        </ProfileScroll>
      </DockedBody>
    </Screen>
  );
}

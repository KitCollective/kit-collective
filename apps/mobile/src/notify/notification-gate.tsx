import { useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { reloadSqliteCaptureSession } from "@/capture/captureSessionSqliteStore";
import { pushDevice } from "./push";
import { forgetTappedNotification, useTappedNotification } from "./push-native";
import { tappedTarget } from "./tapped-target";

/**
 * Keeps this phone registered while someone is signed in, and opens what a tapped notification is
 * about once the tabs are showing, as a mail link does. A push that arrives with the app on screen
 * is not shown: without a notification handler the system keeps it quiet.
 */
export function NotificationGate() {
  const { user, accessToken } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const inTabs = segments[0] === "(tabs)";
  const inCapture = segments[0] === "(capture)";
  const tapped = useTappedNotification();

  useEffect(() => {
    if (accessToken) {
      void pushDevice.register(accessToken);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!tapped) {
      return;
    }
    const target = tappedTarget(tapped);
    // Already adding jerseys: the tap has brought the app forward, which is all it can add.
    if (!target || (target.kind === "sorting" && inCapture)) {
      forgetTappedNotification();
      return;
    }
    if (!user || !inTabs) {
      return;
    }
    forgetTappedNotification();
    if (target.kind === "screens") {
      for (const href of target.hrefs) {
        // SAFETY: mailLinkStack only returns routes that exist under app/(tabs).
        router.push(href as Parameters<typeof router.push>[0]);
      }
      return;
    }
    // The photos live on this phone; a session that was saved or removed since opens nothing.
    if (reloadSqliteCaptureSession(target.sessionId)) {
      router.push({ pathname: "/(capture)/overview", params: { sessionId: target.sessionId } });
    }
  }, [user, inTabs, inCapture, tapped, router]);

  return null;
}

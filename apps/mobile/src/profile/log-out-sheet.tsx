import { useEffect, useState } from "react";
import { logoutSession, revokeAllSessions } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Sheet, Text } from "@/ui";
import { type LogOutScope, logOut } from "./log-out";
import { PROFILE_COPY } from "./profile-copy";
import { SETTINGS_COPY } from "./settings-copy";

export function LogOutSheet({ visible, onDismiss }: { visible: boolean; onDismiss: () => void }) {
  const { accessToken, signOut } = useAuth();
  const [busy, setBusy] = useState<LogOutScope | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible) setFailed(false);
  }, [visible]);

  async function leave(scope: LogOutScope) {
    setBusy(scope);
    setFailed(false);
    const result = await logOut(scope, {
      endSession: async () => accessToken && logoutSession(accessToken),
      endAllSessions: async () => {
        if (!accessToken) throw new Error("Signed out");
        await revokeAllSessions(accessToken);
      },
      forgetLocalSession: signOut,
    });
    setBusy(null);
    setFailed(result === "failed");
  }

  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={SETTINGS_COPY.logOutTitle}
      sentence={SETTINGS_COPY.logOutSentence}
      dismissLabel={PROFILE_COPY.close}
      onDismiss={onDismiss}
      testID="log-out-sheet"
    >
      {failed ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {SETTINGS_COPY.logOutEverywhereFailed}
        </Text>
      ) : null}
      <Button
        variant="destructive"
        label={SETTINGS_COPY.logOut}
        onPress={() => void leave("here")}
        loading={busy === "here"}
        disabled={busy === "everywhere"}
        testID="log-out-here"
      />
      <Button
        variant="secondary"
        label={SETTINGS_COPY.logOutEverywhere}
        onPress={() => void leave("everywhere")}
        loading={busy === "everywhere"}
        disabled={busy === "here"}
        testID="log-out-everywhere"
      />
      <Button variant="text" label={SETTINGS_COPY.cancel} onPress={onDismiss} />
    </Sheet>
  );
}

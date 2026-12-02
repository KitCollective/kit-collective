import { useEffect, useState } from "react";
import { logoutSession, revokeAllSessions } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { Button, Sheet, Text } from "@/ui";
import { type LogOutScope, logOut } from "./log-out";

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
      title={copy.settings.logOutTitle}
      sentence={copy.settings.logOutSentence}
      dismissLabel={copy.profile.close}
      onDismiss={onDismiss}
      testID="log-out-sheet"
      actions={
        <>
          <Button
            variant="destructive"
            label={copy.settings.logOut}
            onPress={() => void leave("here")}
            loading={busy === "here"}
            disabled={busy === "everywhere"}
            testID="log-out-here"
          />
          <Button
            variant="secondary"
            label={copy.settings.logOutEverywhere}
            onPress={() => void leave("everywhere")}
            loading={busy === "everywhere"}
            disabled={busy === "here"}
            testID="log-out-everywhere"
          />
          <Button variant="text" label={copy.settings.cancel} onPress={onDismiss} />
        </>
      }
    >
      {failed ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {copy.settings.logOutEverywhereFailed}
        </Text>
      ) : null}
    </Sheet>
  );
}

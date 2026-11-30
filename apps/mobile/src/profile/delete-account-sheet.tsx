import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { fetchCollectionJerseys } from "@/api/collection";
import { deleteAccount } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Sheet, Text } from "@/ui";
import { PROFILE_COPY } from "./profile-copy";
import { SETTINGS_COPY } from "./settings-copy";
import { deleteSentences } from "./settings-view-model";

export function DeleteAccountSheet({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) {
  const { accessToken, signOut } = useAuth();
  const [jerseyCount, setJerseyCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [consequence, subscription] = deleteSentences(jerseyCount, Platform.OS);

  useEffect(() => {
    if (!visible || !accessToken) return;
    setFailed(false);
    void fetchCollectionJerseys(accessToken)
      .then((response) => setJerseyCount(response.jerseys.length))
      .catch(() => setJerseyCount(null));
  }, [accessToken, visible]);

  async function remove() {
    if (!accessToken) return;
    setBusy(true);
    setFailed(false);
    try {
      await deleteAccount(accessToken);
      await signOut();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={SETTINGS_COPY.deleteTitle}
      sentence={consequence}
      dismissLabel={PROFILE_COPY.close}
      onDismiss={onDismiss}
      testID="delete-account-sheet"
    >
      <Text variant="body" color="contentSecondary">
        {subscription}
      </Text>
      {failed ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {SETTINGS_COPY.deleteFailed}
        </Text>
      ) : null}
      <Button
        variant="destructive"
        label={SETTINGS_COPY.deleteAccount}
        onPress={() => void remove()}
        loading={busy}
        testID="delete-account-confirm"
      />
      <Button variant="text" label={SETTINGS_COPY.cancel} onPress={onDismiss} />
    </Sheet>
  );
}

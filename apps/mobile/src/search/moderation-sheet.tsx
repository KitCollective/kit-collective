import { useState } from "react";
import { Alert } from "react-native";
import { blockPeer, reportPeer } from "@/api/moderation";
import { Button, ListRow, Sheet } from "@/ui";
import { type ModerationAction, moderationConfirm } from "./browse-view-model";

const FAILURE = "Handlingen kunne ikke gennemføres.";
const DONE = "Handlingen er gennemført.";

/**
 * More on another Collector: Rapportér and Blokér, each asking first. One Sheet changes content,
 * so two Modals never have to hand over.
 */
export function ModerationSheet({
  visible,
  onDismiss,
  onDone,
  accessToken,
  peerId,
  handle,
}: {
  visible: boolean;
  onDismiss: () => void;
  /** After the Collector has acknowledged a report or block that went through. */
  onDone: () => void;
  accessToken: string | null;
  peerId: string;
  handle: string;
}) {
  const [asking, setAsking] = useState<ModerationAction | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = asking ? moderationConfirm(asking, handle) : null;

  const close = () => {
    setAsking(null);
    onDismiss();
  };

  const act = async () => {
    if (!accessToken || !asking || !confirm || busy) {
      return;
    }
    setBusy(true);
    try {
      await (asking === "report"
        ? reportPeer(accessToken, peerId, {})
        : blockPeer(accessToken, peerId));
      close();
      Alert.alert(confirm.confirmLabel, DONE, [{ text: "OK", onPress: onDone }]);
    } catch {
      close();
      Alert.alert(confirm.confirmLabel, FAILURE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      variant={confirm ? "confirm" : "form"}
      title={confirm?.title ?? "Mere"}
      sentence={confirm?.consequence}
      dismissLabel="Luk"
      onDismiss={close}
      testID="moderation-sheet"
    >
      {confirm ? (
        <>
          <Button
            variant="destructive"
            label={confirm.confirmLabel}
            loading={busy}
            testID="moderation-confirm"
            onPress={() => void act()}
          />
          <Button variant="text" label="Annuller" onPress={close} />
        </>
      ) : (
        <>
          <ListRow
            variant="link"
            title="Rapportér"
            testID="moderation-report"
            onPress={() => setAsking("report")}
          />
          <ListRow
            variant="destructive"
            title={`Blokér ${handle}`}
            testID="moderation-block"
            onPress={() => setAsking("block")}
          />
        </>
      )}
    </Sheet>
  );
}

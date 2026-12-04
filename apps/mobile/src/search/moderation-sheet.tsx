import { useState } from "react";
import { Alert } from "react-native";
import { blockPeer, reportPeer } from "@/api/moderation";
import { copy } from "@/locales";
import { Button, ListRow, Sheet } from "@/ui";
import { type ModerationAction, moderationConfirm, reportPeerBody } from "./browse-view-model";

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
  userJerseyId,
  testIDPrefix = "moderation",
}: {
  visible: boolean;
  onDismiss: () => void;
  /** After the Collector has acknowledged a report or block that went through. */
  onDone: () => void;
  accessToken: string | null;
  peerId: string;
  handle: string;
  /** The jersey the sheet was opened from, which a report names; null from a profile. */
  userJerseyId: string | null;
  testIDPrefix?: string;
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
        ? reportPeer(accessToken, peerId, reportPeerBody(userJerseyId))
        : blockPeer(accessToken, peerId));
      close();
      Alert.alert(confirm.confirmLabel, copy.search.moderation.done, [
        { text: copy.search.moderation.ok, onPress: onDone },
      ]);
    } catch {
      close();
      Alert.alert(confirm.confirmLabel, copy.search.moderation.failure);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      variant={confirm ? "confirm" : "form"}
      title={confirm?.title ?? copy.search.moderation.more}
      sentence={confirm?.consequence}
      dismissLabel={copy.search.moderation.close}
      onDismiss={close}
      testID={`${testIDPrefix}-sheet`}
      actions={
        confirm ? (
          <>
            <Button
              variant="destructive"
              label={confirm.confirmLabel}
              loading={busy}
              testID={`${testIDPrefix}-confirm`}
              onPress={() => void act()}
            />
            <Button variant="text" label={copy.search.moderation.cancel} onPress={close} />
          </>
        ) : undefined
      }
    >
      {confirm ? null : (
        <>
          <ListRow
            variant="link"
            title={copy.search.moderation.report}
            testID={`${testIDPrefix}-report`}
            onPress={() => setAsking("report")}
          />
          <ListRow
            variant="destructive"
            title={copy.search.moderation.block(handle)}
            testID={`${testIDPrefix}-block`}
            onPress={() => setAsking("block")}
          />
        </>
      )}
    </Sheet>
  );
}

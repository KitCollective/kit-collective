import type { IdentityBlockedCollector } from "@kit/api-contract";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Avatar, Button, Sheet, Text } from "@/ui";
import { unblockCollector } from "./blocks-api";
import { profileStyle } from "./profile-style";

/** No photo: a blocked Collector's picture is not served, so the initial stands in. */
export function BlockedRow({ handle, onLift }: { handle: string; onLift: () => void }) {
  const style = profileStyle(useKitTheme());

  return (
    <View style={style.personRow}>
      <Avatar name={handle} label={handle} />
      <View style={style.personName}>
        <Text variant="label" numberOfLines={1}>
          {handle}
        </Text>
      </View>
      <Button
        variant="secondary"
        label={copy.settings.blockedList.lift}
        onPress={onLift}
        testID={`unblock-${handle}`}
      />
    </View>
  );
}

export function UnblockSheet({
  accessToken,
  collector,
  onLifted,
  onDismiss,
}: {
  accessToken: string;
  /** Null when nothing is being asked. */
  collector: IdentityBlockedCollector | null;
  onLifted: () => void;
  onDismiss: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Keeps the name on the sheet while it slides away.
  const shown = useRef(collector);
  if (collector) shown.current = collector;
  const handle = shown.current?.handle ?? "";

  useEffect(() => {
    if (collector) setFailed(false);
  }, [collector]);

  async function lift(collectorId: string) {
    setBusy(true);
    setFailed(false);
    try {
      await unblockCollector(accessToken, collectorId);
      onLifted();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible={collector !== null}
      variant="confirm"
      title={copy.settings.blockedList.liftTitle(handle)}
      sentence={copy.settings.blockedList.liftSentence(handle)}
      dismissLabel={copy.profile.close}
      onDismiss={onDismiss}
      testID="unblock-sheet"
    >
      {failed ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {copy.settings.blockedList.liftFailed}
        </Text>
      ) : null}
      <Button
        label={copy.settings.blockedList.lift}
        onPress={() => collector && void lift(collector.collectorId)}
        loading={busy}
        testID="unblock-confirm"
      />
      <Button variant="text" label={copy.settings.cancel} onPress={onDismiss} />
    </Sheet>
  );
}

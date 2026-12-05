import { Linking } from "react-native";
import { afterTurnOn, turnOnAction } from "@/capture/stage-leave";
import { copy } from "@/locales";
import type { PushState } from "@/notify/push-device";
import { Button, Sheet } from "@/ui";

type StageLeaveSheetProps = {
  visible: boolean;
  push: PushState | null;
  /** Shows the system's question; answers with push as it is after it. */
  turnOn: () => Promise<PushState | null>;
  /** Push reaches the phone now: out, the server tells when the jerseys are ready. */
  onLeave: () => void;
  /** "Bliv her", or no yes: the Collector stays on the stage. */
  onStay: () => void;
};

/**
 * Asked before leaving the stage when push is off (design lock, "Gå ud – vi giver besked"):
 * without push the Collector stays, so leaving never loses the notice.
 */
export function StageLeaveSheet({ visible, push, turnOn, onLeave, onStay }: StageLeaveSheetProps) {
  const text = copy.capture.stage.leaveSheet;
  const action = turnOnAction(push);

  const onTurnOn = () => {
    if (action === "settings") {
      // Back from Settings the stage looks at push again; the Collector taps back once more.
      onStay();
      void Linking.openSettings();
      return;
    }
    void turnOn().then((next) => (afterTurnOn(next) === "leave" ? onLeave() : onStay()));
  };

  return (
    <Sheet
      visible={visible}
      variant="confirm"
      title={text.title}
      sentence={action === "settings" ? text.blocked : undefined}
      dismissLabel={text.stay}
      onDismiss={onStay}
      testID="stage-leave-sheet"
    >
      <Button
        label={text.turnOn}
        icon="notifications-outline"
        testID="stage-leave-turn-on"
        onPress={onTurnOn}
      />
      <Button variant="text" label={text.stay} testID="stage-leave-stay" onPress={onStay} />
    </Sheet>
  );
}

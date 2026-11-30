import { View } from "react-native";
import Toast, { type ToastConfig, type ToastConfigParams } from "react-native-toast-message";
import { Toast as ToastBody } from "@/ui";
import { bidSentToastMessage } from "./bid-rules";

const BID_SENT_TOAST_TYPE = "bidSent";

/** "Dit bud er sendt til handle" (docs/design-system.md → Foreign UserJersey detail). */
function BidSentToast({ text1 }: ToastConfigParams<undefined>) {
  return (
    <View testID="bid-sent-toast">
      <ToastBody message={text1 ?? ""} />
    </View>
  );
}

/** Config for the `<Toast>` host the foreign UserJersey detail mounts. */
export const bidSentToastConfig: ToastConfig = {
  [BID_SENT_TOAST_TYPE]: (params) => <BidSentToast {...params} />,
};

/** Fire-and-forget: the bid is already sent. */
export function showBidSentToast(handle: string): void {
  Toast.show({
    type: BID_SENT_TOAST_TYPE,
    position: "bottom",
    text1: bidSentToastMessage(handle),
  });
}

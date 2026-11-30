import Toast from "react-native-toast-message";
import { toastConfig } from "@/components/toast-config";
import { DOOR_CLOSE_LABEL, DOOR_TITLE, type DoorSocialProvider } from "@/first-session/door-copy";
import { DoorFace } from "@/first-session/door-faces";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Sheet } from "@/ui";

export type { DoorSocialProvider } from "@/first-session/door-copy";

type DoorSheetProps = {
  visible: boolean;
  email: string;
  emailError: string | null;
  showThrottleBanner: boolean;
  socialBusy: DoorSocialProvider | null;
  emailBusy: boolean;
  onClose: () => void;
  /** Fires once the Modal has left the screen, before another sheet may be shown. */
  onModalHide?: () => void;
  onEmailChange: (value: string) => void;
  onSubmit: () => void;
  onSocial: (provider: DoorSocialProvider) => void;
};

export function DoorSheet({ visible, onClose, onModalHide, ...face }: DoorSheetProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();

  return (
    <Sheet
      visible={visible}
      variant="form"
      title={DOOR_TITLE}
      onDismiss={onClose}
      onModalHide={onModalHide}
      dismissLabel={DOOR_CLOSE_LABEL}
      close={{ label: DOOR_CLOSE_LABEL, testID: "door-close" }}
      avoidKeyboard
      // The Sheet is a native Modal the root <Toast> cannot cover. A host here lets the
      // library's ref-priority stack route the failed-sign-in toast to this surface.
      // docs/design-system.md → Toast.
      overlay={
        visible ? (
          <Toast
            config={toastConfig}
            position="bottom"
            bottomOffset={insets.bottom + theme.space.lg}
          />
        ) : null
      }
    >
      <DoorFace {...face} />
    </Sheet>
  );
}

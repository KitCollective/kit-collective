import Toast from "react-native-toast-message";
import { toastConfig } from "@/components/toast-config";
import type { DoorSocialProvider } from "@/first-session/door-email";
import { DoorFace } from "@/first-session/door-faces";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Sheet } from "@/ui";

export type { DoorSocialProvider } from "@/first-session/door-email";

type DoorSheetProps = {
  visible: boolean;
  email: string;
  emailError: string | null;
  showThrottleBanner: boolean;
  showSuspendedBanner: boolean;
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
      title={copy.firstSession.door.title}
      onDismiss={onClose}
      onModalHide={onModalHide}
      dismissLabel={copy.firstSession.door.close}
      close={{ label: copy.firstSession.door.close, testID: "door-close" }}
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

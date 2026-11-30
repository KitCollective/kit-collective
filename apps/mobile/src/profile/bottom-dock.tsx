import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { profileStyle } from "./profile-style";

/** Content that scrolls above actions held at the bottom, above the keyboard. */
export function DockedBody({ children, dock }: { children: ReactNode; dock: ReactNode }) {
  const style = profileStyle(useKitTheme());
  const insets = useStableSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={style.dockedScreen}
    >
      <View style={style.dockedScreen}>{children}</View>
      <View style={[style.dock, { paddingBottom: insets.bottom + style.dock.gap }]}>{dock}</View>
    </KeyboardAvoidingView>
  );
}

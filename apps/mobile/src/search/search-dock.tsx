import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Icon, Pressable } from "@/ui";
import { searchDockStyle } from "./search-dock-style";

export function SearchDock({
  children,
  hairline = true,
  bottomPadding,
}: {
  children: ReactNode;
  hairline?: boolean;
  /** For a screen with its own rule, such as one above the number pad. */
  bottomPadding?: number;
}) {
  const insets = useStableSafeAreaInsets();
  const style = searchDockStyle(useKitTheme(), { bottomInset: insets.bottom, hairline });

  return (
    <View
      style={[
        style.dock,
        hairline && styles.hairline,
        bottomPadding === undefined ? null : { paddingBottom: bottomPadding },
      ]}
    >
      {children}
    </View>
  );
}

/** A body above a dock that stays above the keyboard. */
export function DockedBody({ children }: { children: ReactNode }) {
  const insets = useStableSafeAreaInsets();
  const style = searchDockStyle(useKitTheme(), { bottomInset: insets.bottom, hairline: false });

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={style.screen}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

/** Write to the owner, as a square beside the primary Button. */
export function MessageDockRow({
  label,
  onMessage,
  testID,
  children,
}: {
  /** Spoken name of the square. */
  label: string;
  onMessage: () => void;
  testID?: string;
  /** The primary Button. */
  children: ReactNode;
}) {
  const insets = useStableSafeAreaInsets();
  const style = searchDockStyle(useKitTheme(), { bottomInset: insets.bottom, hairline: true });

  return (
    <View style={style.row}>
      <Pressable testID={testID} accessibilityLabel={label} onPress={onMessage}>
        <View style={style.square}>
          <Icon name="chatbubble-outline" />
        </View>
      </Pressable>
      <View style={style.primary}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ hairline: { borderTopWidth: StyleSheet.hairlineWidth } });

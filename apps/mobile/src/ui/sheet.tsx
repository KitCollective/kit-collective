import type { ReactNode } from "react";
import { Modal, Pressable as NativePressable, StyleSheet, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { useSheetDismiss } from "@/components/use-sheet-dismiss";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { type SheetVariant, sheetStyle } from "./sheet-style";
import { Text } from "./text";

export type SheetProps = {
  visible: boolean;
  title: string;
  /** For a sheet that opens with a headline of its own. */
  titleHidden?: boolean;
  /** One line under the title. */
  sentence?: string;
  variant?: SheetVariant;
  onDismiss: () => void;
  /** Spoken name of the area outside the sheet that closes it. */
  dismissLabel: string;
  /** Fires once the Modal has left the screen, before a system picker may be shown. */
  onModalHide?: () => void;
  children: ReactNode;
  testID?: string;
};

/** A sheet from the bottom: grabber, title, content. Drag down or tap outside to close. */
export function Sheet({
  visible,
  title,
  titleHidden = false,
  sentence,
  variant = "form",
  onDismiss,
  dismissLabel,
  onModalHide,
  children,
  testID,
}: SheetProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const style = sheetStyle(theme, { variant });
  const drag = useSheetDismiss({ visible, onDismiss, reduceMotion: theme.motion.reduced });

  return (
    <Modal
      animationType="none"
      transparent
      visible={visible}
      onRequestClose={drag.requestDismiss}
      onDismiss={onModalHide}
    >
      <GestureHandlerRootView
        style={styles.root}
        onLayout={(event) => drag.onViewportLayout(event.nativeEvent.layout.height)}
      >
        <NativePressable
          style={StyleSheet.absoluteFill}
          onPress={drag.requestDismiss}
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
        >
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, style.scrim, drag.backdropStyle]}
          />
        </NativePressable>
        <View style={style.stage} pointerEvents="box-none">
          <GestureDetector gesture={drag.pan}>
            <Animated.View
              testID={testID}
              accessibilityViewIsModal
              style={[style.panel, { paddingBottom: insets.bottom }, drag.sheetStyle]}
              onLayout={(event) => drag.onSheetLayout(event.nativeEvent.layout.height)}
            >
              <View style={style.grabberArea} accessibilityElementsHidden>
                <View style={style.grabber} />
              </View>
              <View style={style.body}>
                {titleHidden ? null : (
                  <Text variant="title" accessibilityRole="header">
                    {title}
                  </Text>
                )}
                {sentence ? (
                  <Text variant="body" color="contentSecondary">
                    {sentence}
                  </Text>
                ) : null}
                {children}
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

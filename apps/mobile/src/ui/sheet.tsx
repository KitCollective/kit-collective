import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable as NativePressable,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { useSheetDismiss } from "@/components/use-sheet-dismiss";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { IconButton } from "./icon-button";
import { type SheetVariant, sheetMaxHeight, sheetStyle } from "./sheet-style";
import { Text } from "./text";
import { useLargeText } from "./use-large-text";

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
  /** A cross beside the title, for a sheet with a text field. */
  close?: { label: string; testID?: string };
  /** Keeps the sheet above the keyboard and lets its content scroll when it runs out of room. */
  avoidKeyboard?: boolean;
  /**
   * The primary action and its companions. They sit in a dock under the scroll area, so with large
   * text the content scrolls and the actions stay on screen.
   */
  actions?: ReactNode;
  /** Drawn over the whole Modal, e.g. a toast host the root host cannot reach. */
  overlay?: ReactNode;
  children?: ReactNode;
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
  close,
  avoidKeyboard = false,
  actions,
  overlay,
  children,
  testID,
}: SheetProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { largeText } = useLargeText();
  const style = sheetStyle(theme, {
    variant,
    maxHeight: sheetMaxHeight({ windowHeight, insets, largeText }),
  });
  // With large text the content scrolls and the dock stays under it.
  const scrolls = avoidKeyboard || largeText;
  const drag = useSheetDismiss({ visible, onDismiss, reduceMotion: theme.motion.reduced });

  const heading = titleHidden ? null : (
    <Text variant="title" accessibilityRole="header">
      {title}
    </Text>
  );
  const content = (
    <>
      {close ? (
        <View style={style.header}>
          {heading}
          <IconButton
            variant="soft"
            icon="close"
            label={close.label}
            testID={close.testID}
            onPress={drag.requestDismiss}
          />
        </View>
      ) : (
        heading
      )}
      {sentence ? (
        <Text variant="body" color="contentSecondary">
          {sentence}
        </Text>
      ) : null}
      {children}
    </>
  );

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
        <KeyboardAvoidingView
          behavior={avoidKeyboard && Platform.OS === "ios" ? "padding" : undefined}
          enabled={avoidKeyboard}
          style={style.stage}
          pointerEvents="box-none"
        >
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
              {scrolls ? (
                <GestureDetector gesture={drag.scrollGesture}>
                  <Animated.ScrollView
                    bounces={false}
                    scrollEventThrottle={16}
                    onScroll={drag.scrollHandler}
                    keyboardShouldPersistTaps="handled"
                    style={styles.scroll}
                    contentContainerStyle={style.body}
                  >
                    {content}
                  </Animated.ScrollView>
                </GestureDetector>
              ) : (
                <View style={style.body}>{content}</View>
              )}
              {actions ? <View style={style.dock}>{actions}</View> : null}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
        {overlay}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 }, scroll: { flexGrow: 0 } });

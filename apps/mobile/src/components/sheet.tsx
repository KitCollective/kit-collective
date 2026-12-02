import { Ionicons } from "@expo/vector-icons";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSheetDismiss } from "@/components/use-sheet-dismiss";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Text } from "@/ui";

type SheetVariant = "form" | "door";

type SheetChromeMode = "close" | "back";

function SheetChromeButton({ mode, onPress }: { mode: SheetChromeMode; onPress: () => void }) {
  const theme = useKitTheme();
  const isBack = mode === "back";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isBack ? copy.ui.sheet.back : copy.ui.sheet.close}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: theme.size.hitTarget,
          height: theme.size.hitTarget,
          borderRadius: theme.radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.color.fillTertiary,
        },
        pressed && { opacity: 0.9 },
      ]}
    >
      <Ionicons
        name={isBack ? "chevron-back" : "close"}
        size={22}
        color={theme.color.contentPrimary}
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

type SheetScrollControls = Pick<
  ReturnType<typeof useSheetDismiss>,
  "scrollGesture" | "scrollHandler"
>;

const SheetScrollContext = createContext<SheetScrollControls | null>(null);

export function useSheetScroll(): SheetScrollControls | null {
  return useContext(SheetScrollContext);
}

type SheetProps = {
  visible: boolean;
  title: string;
  /** Read instead of the title, e.g. "Type, nuværende Hjemme" for a single-select sheet. */
  titleAccessibilityLabel?: string;
  onDismiss: () => void;
  children: ReactNode;
  variant?: SheetVariant;
  sentence?: string;
  headerAction?: ReactNode;
  onBack?: () => void;
  /**
   * Fires once the Modal has fully left the screen (iOS `Modal.onDismiss`). Use this to
   * present a system picker/ActionSheet that cannot layer over a still-closing Sheet.
   */
  onModalHide?: () => void;
  /**
   * Omit the top-left circular chrome button (Luk/Tilbage). Only for Sheets that carry
   * their own footer cancel (e.g. the capture Chooser). Swipe-down + scrim still dismiss.
   */
  hideChrome?: boolean;
};

export function Sheet({
  visible,
  title,
  titleAccessibilityLabel,
  onDismiss,
  children,
  variant = "form",
  sentence,
  headerAction,
  onBack,
  onModalHide,
  hideChrome = false,
}: SheetProps) {
  const theme = useKitTheme();
  const styles = sheetStyles(theme);
  const insets = useSafeAreaInsets();
  const isDoor = variant === "door";
  const {
    pan,
    scrollGesture,
    scrollHandler,
    sheetStyle,
    backdropStyle,
    requestDismiss,
    onSheetLayout,
    onViewportLayout,
  } = useSheetDismiss({ visible, onDismiss, reduceMotion: theme.motion.reduced });

  const scrollControls = useMemo<SheetScrollControls>(
    () => ({ scrollGesture, scrollHandler }),
    [scrollGesture, scrollHandler],
  );

  return (
    <Modal
      animationType="none"
      transparent
      visible={visible}
      onRequestClose={requestDismiss}
      onDismiss={onModalHide}
    >
      <GestureHandlerRootView
        style={styles.sheetRoot}
        onLayout={(event) => onViewportLayout(event.nativeEvent.layout.height)}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={requestDismiss}
          accessibilityLabel={copy.ui.sheet.close}
        >
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.color.scrim }, backdropStyle]}
          />
        </Pressable>
        <View style={styles.sheetStage} pointerEvents="box-none">
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                styles.sheet,
                { backgroundColor: theme.color.surface },
                isDoor && [styles.sheetDoor, { marginTop: insets.top + theme.space.sm }],
                sheetStyle,
              ]}
              onLayout={(event) => onSheetLayout(event.nativeEvent.layout.height)}
            >
              <View style={styles.sheetHandleHit} accessibilityElementsHidden>
                <View
                  importantForAccessibility="no-hide-descendants"
                  style={[styles.sheetHandle, { backgroundColor: theme.color.rail }]}
                />
              </View>
              {hideChrome && !headerAction ? null : (
                <View style={styles.sheetHeader}>
                  {hideChrome ? null : (
                    <SheetChromeButton
                      mode={onBack ? "back" : "close"}
                      onPress={onBack ?? requestDismiss}
                    />
                  )}
                  {headerAction ? (
                    <View style={styles.sheetHeaderAction}>{headerAction}</View>
                  ) : null}
                </View>
              )}
              <View style={styles.sheetTitleRegion}>
                <Text
                  variant="title"
                  accessibilityRole="header"
                  accessibilityLabel={titleAccessibilityLabel}
                >
                  {title}
                </Text>
              </View>
              {sentence ? (
                <View style={styles.sheetSentence}>
                  <Text variant="body" color="contentSecondary">
                    {sentence}
                  </Text>
                </View>
              ) : null}
              <SheetScrollContext.Provider value={scrollControls}>
                <View style={[styles.sheetBody, isDoor && styles.sheetBodyDoor]}>{children}</View>
              </SheetScrollContext.Provider>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function sheetStyles(theme: Theme) {
  return StyleSheet.create({
    sheetRoot: {
      flex: 1,
    },
    sheetStage: {
      flex: 1,
      justifyContent: "flex-end",
    },
    sheet: {
      borderTopLeftRadius: theme.radius.lg,
      borderTopRightRadius: theme.radius.lg,
      paddingBottom: theme.space.lg,
      maxHeight: "80%",
      overflow: "hidden",
    },
    sheetDoor: {
      flex: 1,
      maxHeight: "100%",
    },
    sheetHandleHit: {
      alignItems: "center",
      justifyContent: "center",
      paddingTop: theme.space.sm,
      paddingBottom: theme.space.sm,
    },
    sheetHandle: {
      width: theme.size.grabber.width,
      height: theme.size.grabber.height,
      borderRadius: theme.radius.pill,
    },
    sheetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.sm,
      paddingBottom: theme.space.sm,
      gap: theme.space.sm,
    },
    sheetHeaderAction: {
      marginLeft: "auto",
    },
    sheetTitleRegion: {
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.lg,
    },
    sheetSentence: {
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.lg,
    },
    sheetBody: {
      paddingHorizontal: theme.space.lg,
      gap: theme.space.md,
    },
    sheetBodyDoor: {
      flex: 1,
    },
  });
}

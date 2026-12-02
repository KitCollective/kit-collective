import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeScrim } from "@/components/fade-scrim";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { textStyle } from "@/ui/text-style";

/** Height to assume for the header before `onMeasure` reports the real one (below the safe-area inset). */
export function headerFallbackHeight(theme: Theme): number {
  return theme.size.hitTarget + theme.space.lg;
}

type CaptureOverviewHeaderProps = {
  title: string;
  /** `mono` line under the title: photos · sorted. None while Vision runs. */
  caption: string | null;
  onClose: () => void;
  /** `close` is the overview's Luk (X). `back` is a chevron for a screen that steps back to it. */
  leading?: "close" | "back";
  /** Prefix of the title, caption and control test ids. */
  testIDPrefix?: string;
  /** Reports the block's height so the list can start under it. */
  onMeasure: (height: number) => void;
};

/** Pinned overview title: Luk (or Tilbage), the count as title, photos and state in `mono`, under the top fade. */
export function CaptureOverviewHeader({
  title,
  caption,
  onClose,
  leading = "close",
  testIDPrefix = "overview",
  onMeasure,
}: CaptureOverviewHeaderProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const styles = useMemo(() => headerStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const back = leading === "back";

  return (
    <View style={styles.root} pointerEvents="box-none">
      <View
        onLayout={(event: LayoutChangeEvent) => onMeasure(event.nativeEvent.layout.height)}
        style={[
          styles.block,
          { paddingTop: insets.top + theme.space.sm, backgroundColor: theme.color.canvas },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back ? copy.capture.common.back : copy.capture.common.close}
          testID={`${testIDPrefix}-${back ? "back" : "close"}`}
          onPress={onClose}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: theme.color.fillSecondary },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={back ? "chevron-back" : "close"}
            size={theme.space.xl}
            color={theme.color.contentPrimary}
            accessibilityElementsHidden
          />
        </Pressable>
        <View style={styles.copy}>
          <Text
            numberOfLines={1}
            accessibilityRole="header"
            testID={`${testIDPrefix}-title`}
            style={textStyle(theme, { variant: "title", fontsEnabled })}
          >
            {title}
          </Text>
          {caption ? (
            <Text
              numberOfLines={1}
              testID={`${testIDPrefix}-caption`}
              style={textStyle(theme, {
                variant: "caption",
                color: "contentSecondary",
                fontsEnabled,
              })}
            >
              {caption}
            </Text>
          ) : null}
        </View>
      </View>
      <FadeScrim edge="top" />
    </View>
  );
}

function headerStyles(theme: Theme) {
  return StyleSheet.create({
    root: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
    },
    block: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.sm,
    },
    close: {
      width: theme.size.hitTarget,
      height: theme.size.hitTarget,
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
    pressed: {
      opacity: 0.85,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
  });
}

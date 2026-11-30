import { Ionicons } from "@expo/vector-icons";
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeScrim } from "@/components/fade-scrim";
import { copy } from "@/locales";
import { useTypography } from "@/theme/brand-fonts";
import { radius, space, withAlpha } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

const CONTROL_SIZE = 44;

/** Height to assume for the header before `onMeasure` reports the real one (below the safe-area inset). */
export const HEADER_FALLBACK_HEIGHT = CONTROL_SIZE + space.insetLg;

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
  const theme = useTheme();
  const typography = useTypography();
  const insets = useSafeAreaInsets();
  const back = leading === "back";

  return (
    <View style={styles.root} pointerEvents="box-none">
      <View
        onLayout={(event: LayoutChangeEvent) => onMeasure(event.nativeEvent.layout.height)}
        style={[
          styles.block,
          { paddingTop: insets.top + space.insetSm, backgroundColor: theme.canvas },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back ? copy.capture.common.back : copy.capture.common.close}
          testID={`${testIDPrefix}-${back ? "back" : "close"}`}
          onPress={onClose}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: withAlpha(theme.contentPrimary, 0.06) },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={back ? "chevron-back" : "close"}
            size={22}
            color={theme.contentPrimary}
            accessibilityElementsHidden
          />
        </Pressable>
        <View style={styles.copy}>
          <Text
            numberOfLines={1}
            accessibilityRole="header"
            testID={`${testIDPrefix}-title`}
            style={[typography.title, { color: theme.contentPrimary }]}
          >
            {title}
          </Text>
          {caption ? (
            <Text
              numberOfLines={1}
              testID={`${testIDPrefix}-caption`}
              style={[typography.mono, { color: theme.contentSecondary }]}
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

const styles = StyleSheet.create({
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
    gap: space.gapMd,
    paddingHorizontal: space.insetLg,
    paddingBottom: space.insetSm,
  },
  close: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    borderRadius: radius.pill,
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

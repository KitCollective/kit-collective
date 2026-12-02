import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { OverviewRow } from "@/capture/captureOverview";
import { type Theme, useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { textStyle } from "@/ui/text-style";

type CaptureOverviewRowProps = {
  row: OverviewRow;
  testID: string;
  onPress: () => void;
  /** Dimmed and not pressable (a jersey at the 10-photo cap in the add-to-jersey Sheet). */
  disabled?: boolean;
};

/**
 * One jersey of the bulk overview: 4:5 thumb, club (`heading-sm`), season · type (`mono`) and a
 * fixed-width trailing status (docs/design-system.md, Capture session, Revision 2026-10-09, item 3).
 */
export function CaptureOverviewRow({
  row,
  testID,
  onPress,
  disabled = false,
}: CaptureOverviewRowProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const styles = useMemo(() => rowStyles(theme), [theme]);
  const saved = row.kind === "saved";
  const inert = saved || disabled;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        row.statusLabel
          ? `${row.title}, ${row.meta}. ${row.statusLabel}`
          : `${row.title}, ${row.meta}`
      }
      accessibilityState={{ disabled: inert }}
      disabled={inert}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        disabled && styles.dimmed,
        pressed && !inert && styles.pressed,
      ]}
    >
      {row.thumbUri ? (
        <Image
          source={{ uri: row.thumbUri }}
          accessibilityIgnoresInvertColors
          style={[styles.thumb, { backgroundColor: theme.color.fillSecondary }]}
        />
      ) : (
        <View style={[styles.thumb, { backgroundColor: theme.color.fillSecondary }]} />
      )}
      <View style={styles.copy}>
        <Text numberOfLines={1} style={textStyle(theme, { variant: "headingSm", fontsEnabled })}>
          {row.title}
        </Text>
        <Text
          numberOfLines={1}
          style={textStyle(theme, { variant: "caption", color: "contentSecondary", fontsEnabled })}
        >
          {row.meta}
        </Text>
      </View>
      <View style={styles.status} testID={`${testID}-status`}>
        {row.status === "check" ? (
          <View style={[styles.dot, { backgroundColor: theme.color.attention }]} />
        ) : null}
        {saved ? (
          <Ionicons
            name="checkmark-circle"
            size={theme.size.crest.sm}
            color={theme.color.success}
            accessibilityElementsHidden
          />
        ) : null}
        {row.statusLabel ? (
          <Text
            numberOfLines={1}
            style={textStyle(theme, {
              variant: "label",
              color: row.status === "check" ? "contentPrimary" : "contentSecondary",
              fontsEnabled,
            })}
          >
            {row.statusLabel}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function rowStyles(theme: Theme) {
  const thumbWidth = theme.space.lg * 2;
  const thumbHeight = thumbWidth / theme.size.tileAspect;

  return StyleSheet.create({
    row: {
      minHeight: thumbHeight,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.md,
    },
    pressed: {
      opacity: 0.9,
    },
    /** The lock names `opacity.disabled` but gives no value (no token either); 0.4 as Switch and List row lock it. */
    dimmed: {
      opacity: 0.4,
    },
    thumb: {
      width: thumbWidth,
      height: thumbHeight,
      borderRadius: theme.radius.sm,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    /** One fixed width so the trailing status of every row starts on the same x. */
    status: {
      width: theme.space.lg * 4,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: theme.space.sm,
    },
    dot: {
      width: theme.space.sm,
      height: theme.space.sm,
      borderRadius: theme.radius.pill,
    },
  });
}

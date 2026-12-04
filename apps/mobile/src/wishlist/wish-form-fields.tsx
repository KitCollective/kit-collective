import { type ReactNode, useState } from "react";
import { Pressable as NativePressable, ScrollView, View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import type { WishFormPickerRow } from "@/components/wishlist-sheet-logic";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, Icon, JerseyPhoto, Text } from "@/ui";
import { pickerRowStacks, wishFormStyle } from "./wish-form-style";
import type { WishMatchRow } from "./wishlist-match-preview";

export function WishFormBody({ children }: { children: ReactNode }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });

  return <ScrollView style={style.body}>{children}</ScrollView>;
}

export function WishPickerRows({ children }: { children: ReactNode }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });

  return <View style={style.rows}>{children}</View>;
}

/**
 * Label-left, value-right row that opens a full-screen picker. When the value would make the label
 * wrap (large text, a long club name) the label sits above the value instead.
 */
export function WishPickerRow({
  row,
  testID,
  printed = false,
  onPress,
}: {
  row: WishFormPickerRow;
  testID: string;
  /** Prints a chosen value as a season. */
  printed?: boolean;
  onPress: () => void;
}) {
  const theme = useKitTheme();
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const [labelWidth, setLabelWidth] = useState<number | null>(null);
  const [valueWidth, setValueWidth] = useState<number | null>(null);
  const fit = wishFormStyle(theme, { disabled: row.disabled }).pickerFit;
  const stacked = pickerRowStacks({ rowWidth, labelWidth, valueWidth, ...fit });
  const style = wishFormStyle(theme, { disabled: row.disabled, stacked });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${row.label}, ${row.value}`}
      accessibilityState={{ disabled: row.disabled }}
      disabled={row.disabled}
      onPress={onPress}
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
      style={style.row}
    >
      <View style={style.rowContent}>
        <View
          style={style.rowText}
          onLayout={(event) => setLabelWidth(event.nativeEvent.layout.width)}
        >
          <Text variant="body" color={style.labelColor}>
            {row.label}
          </Text>
        </View>
        <View
          style={style.rowText}
          onLayout={(event) => setValueWidth(event.nativeEvent.layout.width)}
        >
          <Text
            variant={row.unset ? "body" : printed ? "seasonSm" : "label"}
            color={row.unset ? style.unsetColor : style.valueColor}
          >
            {row.value}
          </Text>
        </View>
      </View>
      <Icon name="chevron-forward" size="sm" color="contentSecondary" />
    </NativePressable>
  );
}

export function WishField({ label, children }: { label: string; children: ReactNode }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });

  return (
    <View style={style.field}>
      <Text variant="heading" accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** How many jerseys the criteria match right now, with up to two of them. */
export function MatchRow({ row, accessToken }: { row: WishMatchRow; accessToken: string | null }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <View
      testID="wish-form-matches"
      accessible
      accessibilityLabel={row.label}
      accessibilityLiveRegion="polite"
      style={style.matches}
    >
      {row.thumbs.map((thumb) => (
        <JerseyPhoto
          key={thumb.jerseyId}
          variant="thumb"
          source={thumb.thumbUrl ? { uri: resolvePhotoUrl(thumb.thumbUrl), headers } : undefined}
        />
      ))}
      <View style={row.thumbs.length > 0 ? style.matchesAfterPhotos : style.matchesAlone}>
        <Text variant="headingSm">{row.label}</Text>
      </View>
    </View>
  );
}

export function WishSaveDock({
  label,
  loading,
  disabled,
  onSave,
  children,
}: {
  label: string;
  loading: boolean;
  disabled: boolean;
  onSave: () => void;
  /** Sits above the button. */
  children?: ReactNode;
}) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });
  const insets = useStableSafeAreaInsets();

  return (
    <View style={[style.dock, { paddingBottom: insets.bottom + style.dockGap }]}>
      {children}
      <Button
        label={label}
        testID="wish-form-save"
        loading={loading}
        disabled={disabled}
        onPress={onSave}
      />
    </View>
  );
}

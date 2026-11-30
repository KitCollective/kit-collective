import type { ReactNode } from "react";
import { Pressable as NativePressable, ScrollView, View } from "react-native";
import type { WishFormPickerRow } from "@/components/wishlist-sheet-logic";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { Button, Icon, Text } from "@/ui";
import { wishFormStyle } from "./wish-form-style";

export function WishFormBody({ children }: { children: ReactNode }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });

  return <ScrollView style={style.body}>{children}</ScrollView>;
}

export function WishPickerRows({ children }: { children: ReactNode }) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });

  return <View style={style.rows}>{children}</View>;
}

/** Label-left, value-right row that opens a full-screen picker. */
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
  const style = wishFormStyle(useKitTheme(), { disabled: row.disabled });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${row.label}, ${row.value}`}
      accessibilityState={{ disabled: row.disabled }}
      disabled={row.disabled}
      onPress={onPress}
      style={style.row}
    >
      <View style={style.label}>
        <Text variant="body" color={style.labelColor}>
          {row.label}
        </Text>
      </View>
      <View style={style.value}>
        <Text
          variant={row.unset ? "body" : printed ? "seasonSm" : "label"}
          color={row.unset ? style.unsetColor : style.valueColor}
          numberOfLines={1}
        >
          {row.value}
        </Text>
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

export function WishSaveDock({
  label,
  loading,
  disabled,
  onSave,
}: {
  label: string;
  loading: boolean;
  disabled: boolean;
  onSave: () => void;
}) {
  const style = wishFormStyle(useKitTheme(), { disabled: false });
  const insets = useStableSafeAreaInsets();

  return (
    <View style={[style.dock, { paddingBottom: insets.bottom + style.dockGap }]}>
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

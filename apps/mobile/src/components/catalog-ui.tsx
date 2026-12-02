import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, TextInput, type TextInputProps, View } from "react-native";
import { type Theme, type ThemeColor, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Text } from "@/ui";
import { textStyle } from "@/ui/text-style";

export { Sheet, useSheetScroll } from "@/components/sheet";

type MarkProps = {
  label: string;
  size?: "sm" | "md";
};

function monogramFromLabel(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  }

  return label.trim().slice(0, 2).toUpperCase();
}

export function Mark({ label, size = "md" }: MarkProps) {
  const theme = useKitTheme();
  const dimension = size === "sm" ? theme.space.xl : theme.space.xxl;
  const letters = monogramFromLabel(label);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignItems: "center",
        justifyContent: "center",
        width: dimension,
        height: dimension,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.color.fillSecondary,
      }}
    >
      <Text variant="caption">{letters}</Text>
    </View>
  );
}

type SearchFieldVariant = "collection" | "catalog" | "city" | "admin";

type SearchFieldProps = TextInputProps & {
  variant: SearchFieldVariant;
  onClear?: () => void;
};

export function SearchField({ variant, value, onClear, style, ...props }: SearchFieldProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();

  return (
    <View
      testID={`search-field-${variant}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.space.sm,
        minHeight: theme.size.hitTarget,
        borderWidth: 1,
        borderRadius: theme.radius.pill,
        paddingHorizontal: theme.space.lg,
        borderColor: theme.color.borderSubtle,
        backgroundColor: theme.color.surface,
      }}
    >
      <Ionicons
        name="search"
        size={18}
        color={theme.color.contentSecondary}
        accessibilityElementsHidden
      />
      <TextInput
        style={[
          textStyle(theme, { variant: "body", fontsEnabled }),
          { flex: 1, paddingVertical: theme.space.sm },
          style,
        ]}
        placeholderTextColor={theme.color.contentSecondary}
        autoCorrect={false}
        autoCapitalize="none"
        value={value}
        {...props}
      />
      {value && onClear ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.catalog.picker.clearSearch}
          onPress={onClear}
          style={{
            minWidth: theme.size.hitTarget,
            minHeight: theme.size.hitTarget,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="close-circle" size={18} color={theme.color.contentSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

type ListRowProps = {
  title: string;
  meta?: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
};

type SelectFieldProps = {
  value?: string | null;
  placeholder: string;
  onPress: () => void;
  disabled?: boolean;
};

export function SelectField({ value, placeholder, onPress, disabled }: SelectFieldProps) {
  const theme = useKitTheme();
  const displayValue = value ?? placeholder;
  const isEmpty = !value;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isEmpty ? copy.catalog.picker.notSelected(placeholder) : displayValue}
      accessibilityState={{ disabled: disabled ?? false }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: theme.space.md,
          minHeight: theme.size.button,
          paddingHorizontal: theme.space.lg,
          paddingVertical: theme.space.sm,
          borderWidth: 1,
          borderRadius: theme.radius.md,
          borderColor: theme.color.borderSubtle,
          backgroundColor: theme.color.surface,
        },
        pressed && !disabled && { backgroundColor: theme.color.fillSecondary },
        disabled && { opacity: 0.5 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="body" color={isEmpty ? "contentSecondary" : "contentPrimary"}>
          {displayValue}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.color.contentSecondary} />
    </Pressable>
  );
}

export function ListRow({ title, meta, selected, onPress, testID }: ListRowProps) {
  const theme = useKitTheme();

  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: theme.space.md,
          minHeight: theme.size.hitTarget,
          paddingVertical: theme.space.sm,
          paddingHorizontal: theme.space.sm,
          borderRadius: theme.radius.md,
        },
        pressed && { backgroundColor: theme.color.fillSecondary },
        selected && { backgroundColor: theme.color.fillSecondary },
      ]}
    >
      <Mark label={title} />
      <View style={{ flex: 1, gap: theme.space.xxs }}>
        <Text variant="body">{title}</Text>
        {meta ? (
          <Text variant="caption" color="contentSecondary">
            {meta}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <Ionicons name="checkmark" size={20} color={theme.color.contentPrimary} />
      ) : (
        <Ionicons name="chevron-forward" size={18} color={theme.color.contentSecondary} />
      )}
    </Pressable>
  );
}

type BannerTone = "danger" | "warning" | "info" | "success";

type BannerProps = {
  tone: BannerTone;
  message: string;
  action?: ReactNode;
};

function getBannerToneStyles(
  color: ThemeColor,
  tone: BannerTone,
): { background: string; border: string } {
  const background = color.fillSecondary;
  switch (tone) {
    case "danger":
      return { background, border: color.danger };
    case "warning":
      return { background, border: color.attention };
    // `info` is not in the lock: a quiet neutral border stands in.
    case "info":
      return { background, border: color.contentSecondary };
    case "success":
      return { background, border: color.success };
    default: {
      const _exhaustive: never = tone;
      return _exhaustive;
    }
  }
}

export function Banner({ tone, message, action }: BannerProps) {
  const theme: Theme = useKitTheme();
  const toneStyle = getBannerToneStyles(theme.color, tone);

  return (
    <View
      style={{
        borderWidth: 1,
        borderRadius: theme.radius.md,
        padding: theme.space.lg,
        gap: theme.space.sm,
        backgroundColor: toneStyle.background,
        borderColor: toneStyle.border,
      }}
      accessibilityRole="alert"
    >
      <Text variant="body">{message}</Text>
      {action}
    </View>
  );
}

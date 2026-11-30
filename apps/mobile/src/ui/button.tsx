import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { type HapticToken, useKitTheme } from "@/kit-theme";
import { type ButtonVariant, buttonStyle } from "./button-style";
import { Pressable } from "./pressable";
import { Text } from "./text";

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  haptic?: HapticToken;
  /** A mark before the label, e.g. a sign-in provider's. */
  leading?: ReactNode;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  haptic,
  leading,
  testID,
}: ButtonProps) {
  const theme = useKitTheme();
  const state = disabled ? "disabled" : loading ? "loading" : "rest";
  const style = buttonStyle(theme, { variant, state });

  return (
    <Pressable
      testID={testID}
      haptic={haptic}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      <View style={style.container}>
        {loading ? (
          <ActivityIndicator color={theme.color[style.labelColor]} />
        ) : (
          <>
            {leading}
            <Text variant="label" color={style.labelColor} align="center">
              {label}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

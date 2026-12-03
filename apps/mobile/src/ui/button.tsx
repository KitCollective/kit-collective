import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { type HapticToken, useKitTheme } from "@/kit-theme";
import { type ButtonSize, type ButtonVariant, buttonStyle } from "./button-style";
import { Icon, type IconName } from "./icon";
import { Pressable } from "./pressable";
import { Text } from "./text";

export type ButtonProps = {
  label: string;
  /** What a screen reader says when the label alone does not say it, e.g. "+ 50". */
  spokenName?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** `compact` is secondary unless `primary` is asked for; `small` sits inside a bar. */
  size?: ButtonSize;
  disabled?: boolean;
  /** Off, with a label that names what is still missing. */
  waiting?: boolean;
  loading?: boolean;
  haptic?: HapticToken;
  /** A mark before the label, e.g. a sign-in provider's. */
  leading?: ReactNode;
  /** An icon before the label. A pill in a header names its action with one. */
  icon?: IconName;
  /** An icon after the label, e.g. a chevron when the pill opens something. */
  trailingIcon?: IconName;
  testID?: string;
};

export function Button({
  label,
  spokenName,
  onPress,
  size = "default",
  variant = size === "compact" ? "secondary" : "primary",
  disabled = false,
  waiting = false,
  loading = false,
  haptic,
  leading,
  icon,
  trailingIcon,
  testID,
}: ButtonProps) {
  const theme = useKitTheme();
  const off = disabled || waiting;
  const state = waiting ? "waiting" : disabled ? "disabled" : loading ? "loading" : "rest";
  const style = buttonStyle(theme, { variant, state, size });
  const face = (
    <View style={style.container}>
      {loading ? (
        <ActivityIndicator color={theme.color[style.labelColor]} />
      ) : (
        <>
          {leading}
          {icon ? <Icon name={icon} color={style.labelColor} size="sm" /> : null}
          <Text variant={style.labelVariant} color={style.labelColor} align="center">
            {label}
          </Text>
          {trailingIcon ? <Icon name={trailingIcon} color={style.labelColor} size="sm" /> : null}
        </>
      )}
    </View>
  );

  return (
    <Pressable
      testID={testID}
      haptic={haptic}
      onPress={onPress}
      disabled={off || loading}
      accessibilityLabel={spokenName ?? label}
      accessibilityState={{ disabled: off || loading, busy: loading }}
    >
      {style.target ? <View style={style.target}>{face}</View> : face}
    </Pressable>
  );
}

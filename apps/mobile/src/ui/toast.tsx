import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon } from "./icon";
import { Pressable } from "./pressable";
import { Text } from "./text";
import { type ToastVariant, toastStyle } from "./toast-style";

export type ToastProps = {
  message: string;
  variant?: ToastVariant;
  action?: { label: string; onPress: () => void };
};

/** The body of a short message at the bottom. The toast host shows and removes it. */
export function Toast({ message, variant = "neutral", action }: ToastProps) {
  const theme = useKitTheme();
  const style = toastStyle(theme, { variant });

  return (
    <View accessibilityRole="alert" style={style.pill}>
      {variant === "error" ? <Icon name="alert-circle" size="sm" color={style.textColor} /> : null}
      <Text variant="label" color={style.textColor} numberOfLines={2}>
        {message}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityLabel={action.label}>
          <View style={style.action}>
            <Text variant="label" color={style.textColor}>
              {action.label}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

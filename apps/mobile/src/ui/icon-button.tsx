import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon, type IconName } from "./icon";
import { type IconButtonVariant, iconButtonStyle } from "./icon-button-style";
import { Pressable } from "./pressable";

export type IconButtonProps = {
  icon: IconName;
  /** What the button does, for screen readers. */
  label: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  testID?: string;
};

export function IconButton({ icon, label, onPress, variant = "plain", testID }: IconButtonProps) {
  const theme = useKitTheme();
  const style = iconButtonStyle(theme, { variant });

  return (
    <Pressable testID={testID} onPress={onPress} accessibilityLabel={label}>
      <View style={style.container}>
        <Icon name={icon} color={style.iconColor} />
      </View>
    </Pressable>
  );
}

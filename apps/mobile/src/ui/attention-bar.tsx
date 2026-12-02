import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { attentionBarStyle } from "./attention-bar-style";
import { Button } from "./button";
import { Icon } from "./icon";
import { Text } from "./text";

export type AttentionBarProps = {
  message: string;
  action: { label: string; onPress: () => void; disabled?: boolean; testID?: string };
  testID?: string;
};

/** Something on this screen waits for the user, with the one button that answers it. */
export function AttentionBar({ message, action, testID }: AttentionBarProps) {
  const theme = useKitTheme();
  const style = attentionBarStyle(theme);

  return (
    <View testID={testID} style={style.container}>
      <Icon name="alert-circle-outline" color={style.textColor} />
      <View style={style.message}>
        <Text variant="label" color={style.textColor}>
          {message}
        </Text>
      </View>
      <Button size="compact" variant="primary" {...action} />
    </View>
  );
}

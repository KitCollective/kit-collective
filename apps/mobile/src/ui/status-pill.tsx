import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { statusPillStyle } from "./status-pill-style";
import { Text } from "./text";

/** Only for "waiting for you". */
export function StatusPill({ label, testID }: { label: string; testID?: string }) {
  const theme = useKitTheme();
  const style = statusPillStyle(theme);

  return (
    <View testID={testID} style={style.container}>
      <Text variant="caption" color={style.textColor}>
        {label}
      </Text>
    </View>
  );
}

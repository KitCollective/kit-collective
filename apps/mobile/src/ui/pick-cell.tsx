import { Image, Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon } from "./icon";
import { pickCellStyle } from "./pick-cell-style";

export type PickCellProps = {
  uri: string;
  picked: boolean;
  /** What the photo is, for screen readers. */
  label: string;
  onPress: () => void;
  testID?: string;
};

/** One photo of a grid the Collector chooses from. */
export function PickCell({ uri, picked, label, onPress, testID }: PickCellProps) {
  const theme = useKitTheme();
  const style = pickCellStyle(theme, { picked });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: picked }}
      onPress={onPress}
      style={style.cell}
    >
      <Image source={{ uri }} style={style.image} accessibilityIgnoresInvertColors />
      <View style={style.mark}>
        {picked ? <Icon name="checkmark" size="sm" color="contentPrimary" /> : null}
      </View>
    </NativePressable>
  );
}

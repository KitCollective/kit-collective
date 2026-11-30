import { Image, Pressable as NativePressable, View } from "react-native";
import { performHaptic, useKitTheme } from "@/kit-theme";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";
import { photoThumbStyle } from "./photo-thumb-style";

export type PhotoThumbProps = {
  uri: string;
  selected: boolean;
  /** What the photo is, for screen readers. */
  label: string;
  onPress: () => void;
  testID?: string;
};

/** One small photo that can be chosen. */
export function PhotoThumb({ uri, selected, label, onPress, testID }: PhotoThumbProps) {
  const theme = useKitTheme();
  const style = photoThumbStyle(theme, { selected });

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        performHaptic(theme, "step");
        onPress();
      }}
      style={style.lift}
    >
      <View style={style.frame}>
        <Image source={{ uri }} style={jerseyPhotoImageStyle} accessibilityIgnoresInvertColors />
      </View>
    </NativePressable>
  );
}

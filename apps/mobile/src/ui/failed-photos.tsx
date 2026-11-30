import { Image, Pressable as NativePressable, useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { failedPhotosStyle } from "./failed-photos-style";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";
import { pressStyle } from "./pressable-style";

export type FailedPhotosProps = {
  photos: ReadonlyArray<{ key: string; uri: string; label: string; testID?: string }>;
  onPress: (key: string) => void;
  disabled?: boolean;
};

/** The photos that did not get up. Each one can be tapped to try it again. */
export function FailedPhotos({ photos, onPress, disabled = false }: FailedPhotosProps) {
  const theme = useKitTheme();
  const { width } = useWindowDimensions();
  const style = failedPhotosStyle(theme, { windowWidth: width });

  return (
    <View style={style.grid}>
      {photos.map((photo) => (
        <NativePressable
          key={photo.key}
          testID={photo.testID}
          accessibilityRole="button"
          accessibilityLabel={photo.label}
          accessibilityState={{ disabled, busy: disabled }}
          disabled={disabled}
          onPress={() => onPress(photo.key)}
          style={({ pressed }) => [style.cell, pressStyle(theme, { pressed })]}
        >
          <View style={style.photo}>
            <Image
              source={{ uri: photo.uri }}
              style={jerseyPhotoImageStyle}
              accessibilityIgnoresInvertColors
            />
          </View>
        </NativePressable>
      ))}
    </View>
  );
}

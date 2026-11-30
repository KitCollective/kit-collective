import { Image, type ImageSourcePropType, Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { exampleRailStyle } from "./example-rail-style";
import { jerseyPhotoImageStyle } from "./jersey-photo-style";
import { pressStyle } from "./pressable-style";

export type ExampleRailProps = {
  items: ReadonlyArray<{
    id: string;
    source: ImageSourcePropType;
    /** What a screen reader says for the slice. */
    label: string;
    testID?: string;
  }>;
  onPress: (id: string) => void;
};

/** Jerseys hanging side by side from the clothes rail; each one can be tapped. */
export function ExampleRail({ items, onPress }: ExampleRailProps) {
  const theme = useKitTheme();
  const style = exampleRailStyle(theme);

  return (
    <View style={style.container}>
      <View style={style.line} />
      <View style={style.row}>
        {items.map((item) => (
          <NativePressable
            key={item.id}
            testID={item.testID}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={() => onPress(item.id)}
            style={({ pressed }) => [style.slice, pressStyle(theme, { pressed })]}
          >
            <Image source={item.source} resizeMode="cover" style={jerseyPhotoImageStyle} />
          </NativePressable>
        ))}
      </View>
    </View>
  );
}

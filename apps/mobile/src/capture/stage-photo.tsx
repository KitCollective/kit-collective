import { Image, type ImageStyle } from "expo-image";
import type { StyleProp } from "react-native";

/**
 * One photo on the add stage. The stage shows every picked photo at once, and a 12 MP photo
 * decoded at full size is ~48 MB: a hundred of them ended the app as beat 3 began. Early resizing
 * decodes each one at the size it is shown instead.
 */
export function StagePhoto({ uri, style }: { uri: string; style: StyleProp<ImageStyle> }) {
  return (
    <Image enforceEarlyResizing source={{ uri }} contentFit="cover" transition={0} style={style} />
  );
}

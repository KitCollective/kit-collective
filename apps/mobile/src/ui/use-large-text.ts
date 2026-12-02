import { useWindowDimensions } from "react-native";
import { isLargeText } from "./large-text";

/** The text scale of this device, and whether it is one of the accessibility sizes. */
export function useLargeText(): { fontScale: number; largeText: boolean } {
  const { fontScale } = useWindowDimensions();
  return { fontScale, largeText: isLargeText(fontScale) };
}

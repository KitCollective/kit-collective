import { useWindowDimensions } from "react-native";
import { gridColumns, isLargeText } from "./large-text";

/** The text scale of this device, and whether it is one of the accessibility sizes. */
export function useLargeText(): { fontScale: number; largeText: boolean } {
  const { fontScale } = useWindowDimensions();
  return { fontScale, largeText: isLargeText(fontScale) };
}

/** Tiles per row: two, one from the first accessibility size. */
export function useGridColumns(): 1 | 2 {
  return gridColumns(useWindowDimensions().fontScale);
}

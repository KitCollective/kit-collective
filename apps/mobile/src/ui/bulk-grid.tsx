import { Children, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { bulkGridStyle } from "./bulk-grid-style";

/** The jerseys of a bulk add, three to a row. */
export function BulkGrid({ children }: { children: ReactNode }) {
  const theme = useKitTheme();
  const { width } = useWindowDimensions();
  const style = bulkGridStyle(theme, { windowWidth: width });

  return (
    <View style={style.grid}>
      {Children.map(children, (child) => (
        <View style={style.cell}>{child}</View>
      ))}
    </View>
  );
}

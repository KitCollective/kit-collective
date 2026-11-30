import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Text } from "@/ui";
import { profileStyle } from "./profile-style";

/** A heading in a flat list. */
export function SectionHeading({ title }: { title: string }) {
  const style = profileStyle(useKitTheme());
  return (
    <View style={style.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

/** One quiet line under the rows it belongs to. */
export function Footnote({ children }: { children: string }) {
  const style = profileStyle(useKitTheme());
  return (
    <View style={style.footnote}>
      <Text variant="caption" color="contentSecondary">
        {children}
      </Text>
    </View>
  );
}

/** Space that sets the leaving actions apart. */
export function Gap() {
  const style = profileStyle(useKitTheme());
  return <View style={style.endGroup} />;
}

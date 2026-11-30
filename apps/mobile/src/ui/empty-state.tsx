import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useKitTheme } from "@/kit-theme";
import { Button } from "./button";
import { emptyStateStyle } from "./empty-state-style";
import { Text } from "./text";

type Action = { label: string; onPress: () => void; testID?: string };

export type EmptyStateProps = {
  title: string;
  body?: string;
  action: Action;
  secondary?: Action;
  testID?: string;
};

/** Three empty hangers on the rail: the real object, not an illustration of emptiness. */
const HANGERS = [70, 195, 320].map((x) => `M${x} 28V16a9 9 0 1 1 9-9M${x} 28l-44 30h88z`).join("");

export function EmptyState({ title, body, action, secondary, testID }: EmptyStateProps) {
  const theme = useKitTheme();
  const style = emptyStateStyle(theme);

  return (
    <View testID={testID} style={style.container}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={style.art}
      >
        <View style={style.rail} />
        {/* Scales with the screen: the drawing is laid out on a 390 wide rail. */}
        <Svg width="100%" height={theme.space.xxxl + theme.space.lg} viewBox="0 0 390 64">
          <Path
            d={HANGERS}
            fill="none"
            stroke={style.hangerColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={style.copy}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text variant="body" color="contentSecondary">
            {body}
          </Text>
        ) : null}
      </View>
      <View style={style.actions}>
        <Button {...action} />
        {secondary ? <Button variant="secondary" {...secondary} /> : null}
      </View>
    </View>
  );
}

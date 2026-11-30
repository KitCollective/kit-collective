import { View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { useKitTheme } from "@/kit-theme";
import { paywallRailStyle } from "./paywall-rail-style";

// Drawn on a 390 wide rail, and scaled with the screen.
const VIEW_BOX = "0 0 390 144";
const EMPTY_HANGERS = [48, 342].map((x) => `M${x} 28V16a9 9 0 1 1 9-9M${x} 28l-44 30h88z`).join("");
const JERSEY_HANGER = "M195 36V16a9 9 0 1 1 9-9M195 36l-24 12M195 36l24 12";
const JERSEY =
  "M174 42Q195 60 216 42L248 52L270 88L248 100L238 86V138H152V86L142 100L120 88L142 52Z";

/** The rail from the empty places, and the wished jersey landing on it. */
export function PaywallRail() {
  const style = paywallRailStyle(useKitTheme());
  const stroke = {
    fill: "none",
    stroke: style.hangerColor,
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={style.art}
    >
      <View style={style.rail} />
      <Svg width="100%" height={style.height} viewBox={VIEW_BOX}>
        <Path d={EMPTY_HANGERS} {...stroke} />
      </Svg>
      <Animated.View style={[style.jersey, style.landing]}>
        <Svg width="100%" height={style.height} viewBox={VIEW_BOX}>
          <Path d={JERSEY_HANGER} {...stroke} />
          <Path d={JERSEY} fill={style.jerseyColor} />
        </Svg>
      </Animated.View>
    </View>
  );
}

import type { ReactNode } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { applyToAllDockStyle } from "./apply-to-all-dock-style";
import { Text } from "./text";

export type ApplyToAllDockProps = {
  title: string;
  /** How to change one jersey alone. */
  hint: string;
  size: ReactNode;
  conditionTitle: string;
  conditionHint: string;
  condition: ReactNode;
  action: ReactNode;
  testID?: string;
};

/** Samme for alle: size, condition and the one action, over the grid they apply to. */
export function ApplyToAllDock({
  title,
  hint,
  size,
  conditionTitle,
  conditionHint,
  condition,
  action,
  testID,
}: ApplyToAllDockProps) {
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const style = applyToAllDockStyle(theme, { bottomInset: insets.bottom });

  return (
    <View testID={testID} style={style.panel}>
      <View style={style.heading}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="caption" color="contentSecondary">
          {hint}
        </Text>
      </View>
      {size}
      <View style={style.section}>
        <View style={style.heading}>
          <Text variant="headingSm">{conditionTitle}</Text>
          <Text variant="caption" color="contentSecondary">
            {conditionHint}
          </Text>
        </View>
        {condition}
      </View>
      {action}
    </View>
  );
}

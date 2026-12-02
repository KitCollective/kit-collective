import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { applyToAllDockStyle } from "./apply-to-all-dock-style";
import { Button } from "./button";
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
  /** The shared choices in a few words; tapping it opens size and condition. */
  summary: string;
  /** Spoken for the summary button while closed and open. */
  openLabel: string;
  closeLabel: string;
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
  summary,
  openLabel,
  closeLabel,
  testID,
}: ApplyToAllDockProps) {
  const [open, setOpen] = useState(false);
  const theme = useKitTheme();
  const insets = useStableSafeAreaInsets();
  const style = applyToAllDockStyle(theme, { bottomInset: insets.bottom });

  return (
    <View testID={testID} style={style.panel}>
      <View style={style.bar}>
        <View style={style.title}>
          <Text variant="heading" accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Button
          size="compact"
          trailingIcon={open ? "chevron-down" : "chevron-up"}
          label={summary}
          spokenName={open ? closeLabel : openLabel}
          testID={testID ? `${testID}-toggle` : undefined}
          onPress={() => setOpen((current) => !current)}
        />
      </View>
      {open ? (
        <>
          <Text variant="caption" color="contentSecondary">
            {hint}
          </Text>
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
        </>
      ) : null}
      {action}
    </View>
  );
}

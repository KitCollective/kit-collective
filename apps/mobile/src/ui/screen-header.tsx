import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { IconButton, type IconButtonProps } from "./icon-button";
import { screenHeaderStyle } from "./screen-header-style";
import { Text } from "./text";

export type ScreenHeaderProps = {
  title: string;
  /** Raised beside the title. */
  count?: number;
  /** Spoken name of the title and its count, from the locale. */
  accessibilityLabel?: string;
  action?: Pick<IconButtonProps, "icon" | "label" | "onPress" | "testID">;
};

/** The header of a tab place. */
export function ScreenHeader({ title, count, accessibilityLabel, action }: ScreenHeaderProps) {
  const theme = useKitTheme();
  const style = screenHeaderStyle(theme);

  return (
    <View style={style.container}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={accessibilityLabel}
        style={style.titleRow}
      >
        <View style={style.titleText}>
          <Text variant="screenTitle" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Text>
        </View>
        {count === undefined ? null : (
          <Text variant="seasonSm" color="contentSecondary">
            {count}
          </Text>
        )}
      </View>
      {action ? <IconButton variant="filled" {...action} /> : null}
    </View>
  );
}

export type DrillHeaderProps = {
  title: string;
  onBack: () => void;
  /** Spoken name of the back button, from the locale. */
  backLabel: string;
  action?: Pick<IconButtonProps, "icon" | "label" | "onPress" | "testID">;
  testID?: string;
  /** A cross for a screen that is closed, a chevron for one that goes back. */
  backIcon?: "chevron-back" | "close";
  backTestID?: string;
};

/** The header of a screen drilled into: back, title, and at most one action. */
export function DrillHeader({
  title,
  onBack,
  backLabel,
  action,
  testID,
  backIcon = "chevron-back",
  backTestID,
}: DrillHeaderProps) {
  const theme = useKitTheme();
  const style = screenHeaderStyle(theme);

  return (
    <View testID={testID} style={style.drill}>
      <IconButton
        variant="soft"
        icon={backIcon}
        label={backLabel}
        onPress={onBack}
        testID={backTestID}
      />
      <View style={style.drillTitle}>
        <Text variant="heading" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
      </View>
      {action ? <IconButton {...action} /> : null}
    </View>
  );
}

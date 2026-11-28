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

/** The header of a tab place. The drill variant arrives with the first drill screen. */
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
        <Text variant="screenTitle">{title}</Text>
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

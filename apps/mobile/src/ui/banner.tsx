import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { type BannerVariant, bannerStyle } from "./banner-style";
import { Button } from "./button";
import { Icon } from "./icon";
import { Text } from "./text";

export type BannerProps = {
  title: string;
  message?: string;
  variant?: BannerVariant;
  action?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
};

/** Stays on screen until the thing it reports is over. */
export function Banner({ title, message, variant = "neutral", action, testID }: BannerProps) {
  const theme = useKitTheme();
  const style = bannerStyle(theme, { variant });

  return (
    <View testID={testID} style={style.container} accessibilityLiveRegion="polite">
      <Icon name={style.icon} color={style.iconColor} />
      <View
        style={style.copy}
        accessible
        accessibilityRole={variant === "error" ? "alert" : "summary"}
      >
        <Text variant="headingSm">{title}</Text>
        {message ? (
          <Text variant="caption" color="contentSecondary">
            {message}
          </Text>
        ) : null}
      </View>
      {action ? <Button variant="text" {...action} /> : null}
    </View>
  );
}

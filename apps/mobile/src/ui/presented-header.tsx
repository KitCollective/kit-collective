import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Button, type ButtonProps } from "./button";
import { IconButton } from "./icon-button";
import { presentedHeaderStyle } from "./presented-header-style";
import { Text } from "./text";

export type PresentedHeaderProps = {
  /** None on a screen whose heading sits with its content (Tjek: the question under the photo). */
  title?: string;
  /** One quiet line under the title. */
  caption?: string | null;
  onClose: () => void;
  /** Spoken name of the button, from the locale. */
  closeLabel: string;
  /** A cross closes what was opened over the tabs; a chevron steps back to the screen under it. */
  closeIcon?: "close" | "chevron-back";
  closeTestID?: string;
  /** At most one, as a `compact` pill. */
  action?: Pick<ButtonProps, "label" | "icon" | "trailingIcon" | "onPress" | "disabled" | "testID">;
  titleTestID?: string;
  captionTestID?: string;
  testID?: string;
};

/**
 * The top row of a screen presented over the tabs: close left, the title on the same row, and at
 * most one compact action right (Revision 2026-12-03 · Opstramning, rule 1).
 */
export function PresentedHeader({
  title,
  caption,
  onClose,
  closeLabel,
  closeIcon = "close",
  closeTestID,
  action,
  titleTestID,
  captionTestID,
  testID,
}: PresentedHeaderProps) {
  const style = presentedHeaderStyle(useKitTheme());

  return (
    <View testID={testID} style={style.row}>
      <IconButton
        variant="soft"
        icon={closeIcon}
        label={closeLabel}
        onPress={onClose}
        testID={closeTestID}
      />
      {title ? (
        <View style={style.title}>
          <Text
            variant="screenTitle"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            testID={titleTestID}
          >
            {title}
          </Text>
          {caption ? (
            <Text
              variant="caption"
              color="contentSecondary"
              numberOfLines={1}
              testID={captionTestID}
            >
              {caption}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={style.spacer} />
      )}
      {action ? <Button size="compact" {...action} /> : null}
    </View>
  );
}

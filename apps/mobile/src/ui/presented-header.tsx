import { Text as NativeText, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Button, type ButtonProps } from "./button";
import { IconButton, type IconButtonProps } from "./icon-button";
import { presentedHeaderStyle, presentedTitleStyle } from "./presented-header-style";
import { Text } from "./text";
import { maxScaleOf } from "./text-style";
import { useLargeText } from "./use-large-text";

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
  /**
   * The one action as a soft round button instead, where a pill would crowd a long title
   * (Vælg fotos: Kamera). Not together with `action`.
   */
  iconAction?: Pick<IconButtonProps, "icon" | "label" | "onPress" | "testID">;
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
  iconAction,
  titleTestID,
  captionTestID,
  testID,
}: PresentedHeaderProps) {
  const theme = useKitTheme();
  const fontsEnabled = useKitFontsEnabled();
  const { largeText } = useLargeText();
  const style = presentedHeaderStyle(theme);
  const actionButton = action ? <Button size="compact" {...action} /> : null;

  const row = (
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
          {/* The one place a title is fitted: it shares its row with the button and the action. */}
          <NativeText
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={maxScaleOf("screenTitle")}
            testID={titleTestID}
            style={presentedTitleStyle(theme, fontsEnabled)}
          >
            {title}
          </NativeText>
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
      {largeText ? null : actionButton}
      {iconAction ? <IconButton variant="soft" {...iconAction} /> : null}
    </View>
  );

  if (!largeText || !actionButton) {
    return row;
  }
  // With large text the pill grows until it would squeeze the title out of the row.
  return (
    <View>
      {row}
      <View style={style.wrappedAction}>{actionButton}</View>
    </View>
  );
}

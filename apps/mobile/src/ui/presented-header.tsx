import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Button, type ButtonProps } from "./button";
import { IconButton, type IconButtonProps } from "./icon-button";
import { presentedHeaderStyle } from "./presented-header-style";
import { Text } from "./text";
import { useFirstLineSlots } from "./use-first-line-slots";
import { useLargeText } from "./use-large-text";

/**
 * The round button that leaves. Left out only on a screen with no way off but its own dock
 * (first-session jersey details, whose one exit is saving).
 */
type PresentedClose =
  | {
      onClose: () => void;
      /** Spoken name of the button, from the locale. */
      closeLabel: string;
      /** A cross closes what was opened over the tabs; a chevron steps back to the screen under it. */
      closeIcon?: "close" | "chevron-back";
      closeTestID?: string;
    }
  | { onClose?: undefined; closeLabel?: undefined; closeIcon?: undefined; closeTestID?: undefined };

export type PresentedHeaderProps = PresentedClose & {
  /** None on a screen whose heading sits with its content (Tjek: the question under the photo). */
  title?: string;
  /** One quiet line under the title. */
  caption?: string | null;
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
  const { largeText } = useLargeText();
  const style = presentedHeaderStyle(theme);
  const slots = useFirstLineSlots("screenTitle");
  const actionButton = action ? <Button size="compact" {...action} /> : null;

  const row = (
    <View testID={testID} style={style.row}>
      {onClose ? (
        <View style={slots.slot}>
          <IconButton
            variant="soft"
            icon={closeIcon}
            label={closeLabel}
            onPress={onClose}
            testID={closeTestID}
          />
        </View>
      ) : null}
      {title ? (
        <View style={[style.title, slots.title]}>
          {/* A long title wraps under itself; the buttons stay on its first line. */}
          <Text
            variant="screenTitle"
            accessibilityRole="header"
            numberOfLines={2}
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
      {largeText || !actionButton ? null : <View style={slots.slot}>{actionButton}</View>}
      {iconAction ? (
        <View style={slots.slot}>
          <IconButton variant="soft" {...iconAction} />
        </View>
      ) : null}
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

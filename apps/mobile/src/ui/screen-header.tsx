import type { ReactNode } from "react";
import { View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { IconButton, type IconButtonProps } from "./icon-button";
import { drillHeaderTitle, screenHeaderStyle } from "./screen-header-style";
import { Text } from "./text";
import { useFirstLineSlots } from "./use-first-line-slots";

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
  const slots = useFirstLineSlots("screenTitle");

  return (
    <View style={style.container}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={accessibilityLabel}
        style={[style.titleRow, slots.title]}
      >
        <View style={style.titleText}>
          <Text variant="screenTitle" numberOfLines={2}>
            {title}
          </Text>
        </View>
        {count === undefined ? null : (
          <Text variant="seasonSm" color="contentSecondary">
            {count}
          </Text>
        )}
      </View>
      {action ? (
        <View style={slots.slot}>
          <IconButton variant="filled" {...action} />
        </View>
      ) : null}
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
  /** The side's `Crest` 40, or the collector's `Avatar`, between the back button and the title. */
  mark?: ReactNode;
  /** One line under the title, such as "2 trøjer". */
  caption?: string | null;
  captionTestID?: string;
};

/**
 * The header of a screen drilled into: back, the mark when there is one, the title, and at most
 * one action, on one row (docs/design-system.md → Revision 2026-12-03 · Opstramning, part 1).
 */
export function DrillHeader({
  title,
  onBack,
  backLabel,
  action,
  testID,
  backIcon = "chevron-back",
  backTestID,
  mark,
  caption,
  captionTestID,
}: DrillHeaderProps) {
  const theme = useKitTheme();
  const style = screenHeaderStyle(theme);
  const titleRole = drillHeaderTitle({ hasMark: Boolean(mark), hasCaption: Boolean(caption) });
  const slots = useFirstLineSlots(titleRole.variant);

  return (
    <View testID={testID} style={style.drill}>
      <View style={slots.slot}>
        <IconButton
          variant="soft"
          icon={backIcon}
          label={backLabel}
          onPress={onBack}
          testID={backTestID}
        />
      </View>
      <View style={style.drillIdentity}>
        {mark ? <View style={slots.slot}>{mark}</View> : null}
        <View style={[style.drillTitle, slots.title]}>
          <Text
            variant={titleRole.variant}
            accessibilityRole="header"
            numberOfLines={titleRole.numberOfLines}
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
      </View>
      {action ? (
        <View style={slots.slot}>
          <IconButton {...action} />
        </View>
      ) : null}
    </View>
  );
}

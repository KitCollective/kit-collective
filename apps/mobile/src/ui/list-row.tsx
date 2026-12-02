import { Pressable as NativePressable, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { Icon } from "./icon";
import { type ListRowTone, listRowStyle } from "./list-row-style";
import { Switch } from "./switch";
import { Text } from "./text";
import { useLargeText } from "./use-large-text";

export type ListRowProps = {
  title: string;
  helper?: string;
  /** Inside a container that already has its own side padding, such as a sheet. */
  flush?: boolean;
  testID?: string;
} & (
  | { variant: "link"; onPress: () => void }
  | { variant: "value"; value: string; onPress: () => void }
  | { variant: "switch"; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }
  | { variant: "status"; status: string }
  | { variant: "destructive"; onPress: () => void }
);

/** One line of a flat list: hairline below, no card. */
export function ListRow(props: ListRowProps) {
  const theme = useKitTheme();
  const { title, helper, testID } = props;
  const tone: ListRowTone = props.variant === "destructive" ? "danger" : "neutral";
  const style = listRowStyle(theme, { tone, twoLines: Boolean(helper), flush: props.flush });
  const trailingText =
    props.variant === "value" ? props.value : props.variant === "status" ? props.status : null;
  // With large text a value would make its label wrap letter by letter: it goes under the label.
  const { largeText } = useLargeText();
  const stacked = largeText && trailingText !== null;
  const valueText = trailingText ? (
    <Text variant="body" color="contentSecondary" numberOfLines={1}>
      {trailingText}
    </Text>
  ) : null;

  const content = (
    <>
      <View style={style.main}>
        <Text variant="body" color={style.titleColor}>
          {title}
        </Text>
        {stacked ? valueText : null}
        {helper ? (
          <Text variant="caption" color="contentSecondary">
            {helper}
          </Text>
        ) : null}
      </View>
      <View style={style.trailing}>
        {stacked ? null : valueText}
        {props.variant === "switch" ? (
          <Switch
            value={props.on}
            onChange={props.onChange}
            disabled={props.disabled}
            label={helper ? `${title}, ${helper}` : title}
            testID={testID}
          />
        ) : null}
        {props.variant === "link" || props.variant === "value" ? (
          <Icon name="chevron-forward" size="sm" color="contentSecondary" />
        ) : null}
      </View>
    </>
  );

  if (props.variant === "switch" || props.variant === "status") {
    return (
      <View accessible={props.variant === "status"} style={style.row}>
        {content}
      </View>
    );
  }

  return (
    <NativePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[title, trailingText, helper].filter(Boolean).join(", ")}
      onPress={props.onPress}
      style={style.row}
    >
      {content}
    </NativePressable>
  );
}

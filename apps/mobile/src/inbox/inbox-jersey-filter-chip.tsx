import { View } from "react-native";
import { inboxJerseyFilterChipStyle } from "@/inbox/inbox-jersey-filter-chip-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Pressable, Text } from "@/ui";

type InboxJerseyFilterChipProps = {
  /** The jersey's kit line (club and season); null while the Indbakke has not loaded. */
  kitLine: string | null;
  onClear: () => void;
};

/** The quiet way out of "Indbakke for this jersey". */
export function InboxJerseyFilterChip({ kitLine, onClear }: InboxJerseyFilterChipProps) {
  const style = inboxJerseyFilterChipStyle(useKitTheme());
  const label = kitLine ?? copy.inbox.jerseyFilter.thisJersey;

  return (
    <View style={style.wrapper}>
      <Pressable
        testID="inbox-jersey-filter"
        accessibilityLabel={copy.inbox.jerseyFilter.remove(label)}
        onPress={onClear}
      >
        <View style={style.chip}>
          <View style={style.label}>
            <Text variant="label" numberOfLines={1}>
              {label}
            </Text>
          </View>
          <Icon name="close" size="sm" />
        </View>
      </Pressable>
    </View>
  );
}

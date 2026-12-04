import type { CollectionJersey } from "@kit/api-contract";
import { useMemo } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import type { CollectionFilters, FilterChoice } from "@/collection/collection-filter";
import { type FilterSheetOption, filterSheetView } from "@/collection/filter-sheet-model";
import { FILTER_SHEET_GROUPS_MAX, filterSheetStyle } from "@/collection/filter-sheet-style";
import { Sheet, useSheetScroll } from "@/components/sheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Text } from "@/ui";

type FilterSheetProps = {
  visible: boolean;
  /** The list before filters (side and search applied), for the live count. */
  jerseys: CollectionJersey[];
  draft: CollectionFilters;
  onToggle: (choice: FilterChoice) => void;
  onReset: () => void;
  /** "Vis N trøjer": the caller applies the draft and closes the sheet. */
  onApply: () => void;
  onDismiss: () => void;
};

/**
 * Filtrér (docs/design-system.md, Revision 2026-12-03 · Samling 2.1, B): Årti, Type and Vis kun
 * as `filter` chips, "Nulstil" on the right, and "Vis N trøjer" counted before the tap. The one
 * place on Samling with kit-type chips (the lock's exception).
 */
export function FilterSheet({
  visible,
  jerseys,
  draft,
  onToggle,
  onReset,
  onApply,
  onDismiss,
}: FilterSheetProps) {
  const style = filterSheetStyle(useKitTheme());
  const view = useMemo(() => filterSheetView(jerseys, draft), [jerseys, draft]);

  return (
    <Sheet
      visible={visible}
      title={copy.collection.filter.title}
      onDismiss={onDismiss}
      variant="form"
      headerAction={
        view.canReset ? (
          <Button
            variant="text"
            label={copy.collection.filter.reset}
            onPress={onReset}
            testID="collection-filter-reset"
          />
        ) : null
      }
    >
      <FilterGroups groups={view.groups} onToggle={onToggle} />
      <View style={style.apply}>
        <Button label={view.applyLabel} onPress={onApply} testID="collection-filter-apply" />
      </View>
    </Sheet>
  );
}

type FilterGroupsProps = {
  groups: ReturnType<typeof filterSheetView>["groups"];
  onToggle: (choice: FilterChoice) => void;
};

/** The groups scroll inside the sheet when large text makes them taller than half the screen. */
function FilterGroups({ groups, onToggle }: FilterGroupsProps) {
  const style = filterSheetStyle(useKitTheme());
  const { height } = useWindowDimensions();
  const sheetScroll = useSheetScroll();

  const list = (
    <Animated.ScrollView
      onScroll={sheetScroll?.scrollHandler}
      scrollEventThrottle={16}
      style={{ maxHeight: height * FILTER_SHEET_GROUPS_MAX }}
      contentContainerStyle={style.groups}
      testID="collection-filter-groups"
    >
      {groups.map((group) => (
        <View key={group.key} style={style.group}>
          <Text accessibilityRole="header" variant="label" color="contentSecondary">
            {group.title}
          </Text>
          <View style={style.chips}>
            {group.options.map((option) => (
              <FilterChip key={option.key} option={option} onToggle={onToggle} />
            ))}
          </View>
        </View>
      ))}
    </Animated.ScrollView>
  );

  return sheetScroll ? (
    <GestureDetector gesture={sheetScroll.scrollGesture}>{list}</GestureDetector>
  ) : (
    list
  );
}

/** A `filter` chip: a checkbox, so more than one in a group may be on. */
function FilterChip({
  option,
  onToggle,
}: {
  option: FilterSheetOption;
  onToggle: (choice: FilterChoice) => void;
}) {
  const style = filterSheetStyle(useKitTheme());

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: option.selected }}
      accessibilityLabel={option.label}
      testID={`collection-filter-option-${option.key}`}
      onPress={() => onToggle(option.choice)}
      style={({ pressed }) => [
        style.chip,
        option.selected && style.chipSelected,
        pressed && style.chipPressed,
      ]}
    >
      <Text variant="label" color={option.selected ? "contentInverse" : "contentPrimary"}>
        {option.label}
      </Text>
    </Pressable>
  );
}

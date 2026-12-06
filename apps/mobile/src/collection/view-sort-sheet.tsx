import { Pressable, StyleSheet, View } from "react-native";
import { CollectionChip } from "@/collection/collection-chip";
import type { CollectionShowOnly, ShowOnlyOption } from "@/collection/collection-filter";
import { COLLECTION_SORTS, type CollectionSort } from "@/collection/collection-view-model";
import { Sheet } from "@/components/sheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Text } from "@/ui";

type ViewSortSheetProps = {
  visible: boolean;
  sort: CollectionSort;
  /** The Vis kun chips with their counts over the list the crest already narrowed. */
  showOnly: ShowOnlyOption[];
  onToggleShowOnly: (value: CollectionShowOnly) => void;
  onSelectSort: (sort: CollectionSort) => void;
  onDismiss: () => void;
};

/**
 * Vis og sortér (docs/design-system.md → Collection grid, Revision 2026-10-10): Sheet `form`.
 * A tap on a Vis kun chip or a sort applies it and closes the sheet. Until Samling 2.1 slice 2
 * replaces it with the tool row and slice 3 with the sheet "Filtrér".
 */
export function ViewSortSheet({
  visible,
  sort,
  showOnly,
  onToggleShowOnly,
  onSelectSort,
  onDismiss,
}: ViewSortSheetProps) {
  const theme = useKitTheme();

  return (
    <Sheet
      visible={visible}
      title={copy.collection.viewSort.title}
      onDismiss={onDismiss}
      variant="form"
    >
      <View style={{ gap: theme.space.sm }}>
        <Text accessibilityRole="header" variant="label" color="contentSecondary">
          {copy.collection.filter.groups.showOnly}
        </Text>
        <View style={[styles.chips, { gap: theme.space.sm }]}>
          {showOnly.map((option) => (
            <CollectionChip
              key={option.value}
              label={option.label}
              count={option.count}
              selected={option.selected}
              testID={`collection-show-only-option-${option.value}`}
              onPress={() => {
                onToggleShowOnly(option.value);
                onDismiss();
              }}
            />
          ))}
        </View>
        <View style={{ marginTop: theme.space.md }}>
          <Text accessibilityRole="header" variant="label" color="contentSecondary">
            {copy.collection.viewSort.sort}
          </Text>
        </View>
        <View accessibilityRole="radiogroup">
          {COLLECTION_SORTS.map((option, index) => {
            const selected = sort === option;
            const last = index === COLLECTION_SORTS.length - 1;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={copy.collection.sorts[option]}
                testID={`collection-sort-option-${option}`}
                onPress={() => {
                  onSelectSort(option);
                  onDismiss();
                }}
                style={({ pressed }) => [
                  styles.sortRow,
                  {
                    minHeight: theme.size.row,
                    borderBottomColor: last ? "transparent" : theme.color.borderSubtle,
                  },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text variant="label">{copy.collection.sorts[option]}</Text>
                {selected ? <Icon name="checkmark" /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  sortRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});

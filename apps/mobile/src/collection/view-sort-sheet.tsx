import { Pressable, StyleSheet, View } from "react-native";
import { CollectionChip } from "@/collection/collection-chip";
import {
  COLLECTION_SORTS,
  COLLECTION_VIEWS,
  type CollectionSort,
  type CollectionView,
} from "@/collection/collection-view-model";
import { Sheet } from "@/components/sheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Icon, Text } from "@/ui";

type ViewSortSheetProps = {
  visible: boolean;
  view: CollectionView;
  sort: CollectionSort;
  /** Count of each view over the list the shortcut already narrowed. */
  viewCounts: Record<CollectionView, number>;
  onSelectView: (view: CollectionView) => void;
  onSelectSort: (sort: CollectionSort) => void;
  onDismiss: () => void;
};

/**
 * Vis og sortér (docs/design-system.md → Collection grid, Revision 2026-10-10): Sheet `form`.
 * A tap on a view or a sort applies it and closes the sheet.
 */
export function ViewSortSheet({
  visible,
  view,
  sort,
  viewCounts,
  onSelectView,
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
          {copy.collection.viewSort.view}
        </Text>
        <View accessibilityRole="radiogroup" style={[styles.chips, { gap: theme.space.sm }]}>
          {COLLECTION_VIEWS.map((option) => (
            <CollectionChip
              key={option}
              label={copy.collection.views[option]}
              count={viewCounts[option]}
              selected={view === option}
              testID={`collection-view-option-${option}`}
              onPress={() => {
                onSelectView(option);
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

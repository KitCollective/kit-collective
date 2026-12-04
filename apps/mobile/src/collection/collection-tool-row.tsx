import type { CollectionJersey } from "@kit/api-contract";
import { useReducer, useState } from "react";
import { Pressable as NativePressable, TextInput, View } from "react-native";
import type { CollectionFilters } from "@/collection/collection-filter";
import {
  activeFilterChips,
  sortOptions,
  sortPillLabel,
  viewToggle,
} from "@/collection/collection-tool-row-model";
import { collectionToolRowStyle, sortMenuStyle } from "@/collection/collection-tool-row-style";
import type { CollectionSort } from "@/collection/collection-view-model";
import type { CollectionLayout } from "@/collection/collection-view-prefs";
import { FilterSheet } from "@/collection/filter-sheet";
import { CLOSED_FILTER_SHEET, filterSheetReducer } from "@/collection/filter-sheet-model";
import { Sheet } from "@/components/sheet";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { Icon, IconButton, Pressable, Text } from "@/ui";

type CollectionToolRowProps = {
  query: string;
  onQueryChange: (query: string) => void;
  /** Left out where the list keeps its own order (the rail): the sort pill is not shown. */
  sort?: CollectionSort;
  onSortChange?: (sort: CollectionSort) => void;
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
  /** Left out where filters do not apply (the rail): no active filter chips. */
  filters?: CollectionFilters;
  onFiltersChange?: (filters: CollectionFilters) => void;
  /**
   * The list before filters (side and search applied): the sheet "Filtrér" counts over it.
   * Left out where filters do not apply (the rail): no filter button.
   */
  filterBase?: CollectionJersey[];
};

/**
 * Search, sort, filter and view in one row, then a removable chip per active filter
 * (docs/design-system.md, Revision 2026-12-03 · Samling 2.1, A).
 */
export function CollectionToolRow({
  query,
  onQueryChange,
  sort,
  onSortChange,
  layout,
  onLayoutChange,
  filters,
  onFiltersChange,
  filterBase,
}: CollectionToolRowProps) {
  const theme = useKitTheme();
  const style = collectionToolRowStyle(theme);
  const fontsEnabled = useKitFontsEnabled();
  const [sortOpen, setSortOpen] = useState(false);
  const [filterSheet, dispatchFilterSheet] = useReducer(filterSheetReducer, CLOSED_FILTER_SHEET);
  const toggle = viewToggle(layout);
  const chips = filters && onFiltersChange ? activeFilterChips(filters) : [];

  return (
    <View testID="collection-tool-row" style={style.row}>
      <View style={style.search}>
        <Icon name="search" size="sm" color="contentSecondary" />
        <TextInput
          testID="collection-search"
          value={query}
          onChangeText={onQueryChange}
          accessibilityLabel={copy.collection.search.placeholder}
          placeholder={copy.collection.search.placeholder}
          placeholderTextColor={style.placeholderColor}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="never"
          style={[style.input, !fontsEnabled && { fontFamily: undefined }]}
        />
        {query ? (
          <NativePressable
            testID="collection-search-clear"
            accessibilityRole="button"
            accessibilityLabel={copy.collection.search.clear}
            hitSlop={style.clearSlop}
            onPress={() => onQueryChange("")}
          >
            <Icon name="close-circle" size="sm" color="contentSecondary" />
          </NativePressable>
        ) : null}
      </View>
      {sort && onSortChange ? (
        <Pressable
          testID="collection-sort"
          accessibilityLabel={copy.collection.toolRow.sortPill(sortPillLabel(sort))}
          onPress={() => setSortOpen(true)}
        >
          <View style={style.target}>
            <View style={style.pill}>
              <Text variant="label">{sortPillLabel(sort)}</Text>
              <Icon name="chevron-down" size="sm" />
            </View>
          </View>
        </Pressable>
      ) : null}
      {filterBase && filters ? (
        <IconButton
          variant="soft"
          icon="options-outline"
          label={copy.collection.toolRow.filter}
          testID="collection-filter"
          onPress={() => dispatchFilterSheet({ type: "open", applied: filters })}
        />
      ) : null}
      <IconButton
        variant="soft"
        icon={toggle.icon}
        label={toggle.label}
        testID="collection-view-toggle"
        onPress={() => onLayoutChange(toggle.next)}
      />
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          testID={`collection-active-filter-${chip.key}`}
          accessibilityLabel={chip.removeLabel}
          onPress={() => onFiltersChange?.(chip.without)}
        >
          <View style={style.target}>
            <View style={[style.pill, style.activePill]}>
              <Text variant="label" color="contentInverse">
                {chip.label}
              </Text>
              <Icon name="close" size="sm" color="contentInverse" />
            </View>
          </View>
        </Pressable>
      ))}
      {sort && onSortChange ? (
        <SortMenu
          visible={sortOpen}
          sort={sort}
          onSelect={(next) => {
            onSortChange(next);
            setSortOpen(false);
          }}
          onDismiss={() => setSortOpen(false)}
        />
      ) : null}
      {filterBase && onFiltersChange ? (
        <FilterSheet
          visible={filterSheet.open}
          jerseys={filterBase}
          draft={filterSheet.draft}
          onToggle={(choice) => dispatchFilterSheet({ type: "toggle", choice })}
          onReset={() => dispatchFilterSheet({ type: "reset" })}
          onApply={() => {
            onFiltersChange(filterSheet.draft);
            dispatchFilterSheet({ type: "close" });
          }}
          onDismiss={() => dispatchFilterSheet({ type: "close" })}
        />
      ) : null}
    </View>
  );
}

type SortMenuProps = {
  visible: boolean;
  sort: CollectionSort;
  onSelect: (sort: CollectionSort) => void;
  onDismiss: () => void;
};

/** A small Sheet with the three sorts; a tap applies one and closes it. */
function SortMenu({ visible, sort, onSelect, onDismiss }: SortMenuProps) {
  const style = sortMenuStyle(useKitTheme());
  const options = sortOptions(sort);

  return (
    <Sheet
      visible={visible}
      title={copy.collection.toolRow.sortTitle}
      onDismiss={onDismiss}
      variant="form"
    >
      <View accessibilityRole="radiogroup">
        {options.map((option, index) => (
          <NativePressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: option.selected }}
            accessibilityLabel={option.label}
            testID={`collection-sort-option-${option.value}`}
            onPress={() => onSelect(option.value)}
            style={[style.row, index === options.length - 1 && style.last]}
          >
            <Text variant="label">{option.label}</Text>
            {option.selected ? <Icon name="checkmark" /> : null}
          </NativePressable>
        ))}
      </View>
    </Sheet>
  );
}

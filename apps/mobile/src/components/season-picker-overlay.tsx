import type { CatalogPickerItem } from "@kit/api-contract";
import { useMemo, useState } from "react";
import { ScrollView } from "react-native";
import { groupSeasonsByDecade, initialDecade } from "@/capture/seasonDecades";
import type { CatalogPickerRow } from "@/catalog/catalogPickerRow";
import { resolveSeasonPickerRows } from "@/catalog/liveCatalogPicker";
import { CatalogPickerModal } from "@/components/catalog-picker-modal";
import { copy } from "@/locales";
import { ChoiceRow, Crest, Inline, Inset, Text, TextTabs } from "@/ui";

type SeasonPickerOverlayProps = {
  visible: boolean;
  seasons?: CatalogPickerItem[];
  clubId?: string | null;
  /** The club or national team the seasons belong to, shown above them. */
  sideName?: string | null;
  selectedId: string | null;
  loading?: boolean;
  errorMessage?: string | null;
  onSelect: (item: CatalogPickerRow) => void;
  onDismiss: () => void;
};

/** Board Tilføj · Vælg sæson: decades as tabs, seasons in the printed face. */
export function SeasonPickerOverlay({
  visible,
  seasons,
  sideName = null,
  selectedId,
  loading = false,
  errorMessage = null,
  onSelect,
  onDismiss,
}: SeasonPickerOverlayProps) {
  // Null until a tab is pressed, so the decade of the chosen season leads.
  const [tab, setTab] = useState<string | null>(null);
  const decades = useMemo(
    () => groupSeasonsByDecade(resolveSeasonPickerRows({ liveSeasons: seasons })),
    [seasons],
  );
  const open = decades.find((decade) => decade.key === tab)?.key;
  const activeDecade = open ?? initialDecade(decades, selectedId);
  const items = decades.find((decade) => decade.key === activeDecade)?.seasons ?? [];
  const dismiss = () => {
    setTab(null);
    onDismiss();
  };

  return (
    <CatalogPickerModal
      visible={visible}
      title={copy.catalog.season.title}
      searchable={false}
      searchPlaceholder=""
      query=""
      onQueryChange={() => undefined}
      items={items}
      selectedId={selectedId}
      loading={loading}
      errorMessage={errorMessage}
      emptyMessage={copy.catalog.season.empty}
      header={
        <>
          {sideName ? (
            <Inset x="lg" y="sm">
              <Inline gap="md">
                <Crest name={sideName} size="lg" />
                <Text variant="title" numberOfLines={1}>
                  {sideName}
                </Text>
              </Inline>
            </Inset>
          ) : null}
          {decades.length > 1 && activeDecade ? (
            <Inline>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <TextTabs
                  tabs={decades.map((decade) => ({
                    value: decade.key,
                    label: decade.label,
                    testID: `season-decade-${decade.key}`,
                  }))}
                  value={activeDecade}
                  onChange={setTab}
                />
              </ScrollView>
            </Inline>
          ) : null}
        </>
      }
      renderRow={(item, row) => (
        <ChoiceRow
          title={item.label}
          print
          selected={row.selected}
          testID={`catalog-picker-row-${item.label}`}
          onPress={row.onPress}
        />
      )}
      onSelect={(item) => {
        onSelect(item);
        dismiss();
      }}
      onDismiss={dismiss}
    />
  );
}

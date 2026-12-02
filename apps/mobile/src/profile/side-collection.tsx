import type { CollectionJersey } from "@kit/api-contract";
import { useState } from "react";
import { ActiveViewChip } from "@/collection/active-view-chip";
import { CollectionGrid } from "@/collection/collection-grid";
import { CollectionLoading } from "@/collection/collection-loading";
import {
  buildCollectionView,
  type CollectionSort,
  type CollectionView,
  crestFilters,
  toListRows,
} from "@/collection/collection-view-model";
import { CrestFilterBar } from "@/collection/crest-filter-bar";
import { FilteredEmpty } from "@/collection/filtered-empty";
import { ViewSortSheet } from "@/collection/view-sort-sheet";
import { copy } from "@/locales";
import { EmptyState, Inset } from "@/ui";
import { gridColumns } from "@/ui/large-text";
import { useLargeText } from "@/ui/use-large-text";
import type { Loaded } from "./use-loaded";

type SideCollectionProps = {
  state: Loaded<CollectionJersey[]>;
  onRetry: () => void;
  /** The chosen crest; null is Alle. */
  teamKey: string | null;
  onSelectSide: (teamKey: string | null) => void;
  accessToken: string | null;
  bottomInset: number;
  onOpen: (jerseyId: string) => void;
};

/** Samling's grid under its crest filter. View and sort start fresh and are not remembered. */
export function SideCollection({
  state,
  onRetry,
  teamKey,
  onSelectSide,
  accessToken,
  bottomInset,
  onOpen,
}: SideCollectionProps) {
  const [view, setView] = useState<CollectionView>("all");
  const [sort, setSort] = useState<CollectionSort>("latest");
  const [viewSortOpen, setViewSortOpen] = useState(false);
  const columns = gridColumns(useLargeText().fontScale);

  if (state.status === "loading") {
    return <CollectionLoading />;
  }
  if (state.status === "error") {
    return (
      <Inset y="xxl">
        <EmptyState
          title={copy.collection.error.title}
          body={copy.collection.error.body}
          action={{ label: copy.collection.error.retry, onPress: onRetry }}
        />
      </Inset>
    );
  }

  const jerseys = state.value;
  const collection = buildCollectionView({ jerseys, teamKey, view, sort });
  const showAll = () => {
    onSelectSide(null);
    setView("all");
  };

  return (
    <>
      <CrestFilterBar
        crests={crestFilters(jerseys)}
        selected={collection.teamKey}
        accessToken={accessToken}
        onSelect={onSelectSide}
        onViewControlPress={() => setViewSortOpen(true)}
      />
      {view === "all" ? null : (
        <ActiveViewChip label={copy.collection.views[view]} onClear={() => setView("all")} />
      )}
      {collection.noResult ? (
        <FilteredEmpty title={collection.noResult.title} onClear={showAll} />
      ) : (
        <CollectionGrid
          rows={toListRows(collection.groups, columns)}
          columns={columns}
          accessToken={accessToken}
          bottomInset={bottomInset}
          onOpen={onOpen}
        />
      )}
      <ViewSortSheet
        visible={viewSortOpen}
        view={view}
        sort={sort}
        viewCounts={collection.viewCounts}
        onSelectView={setView}
        onSelectSort={setSort}
        onDismiss={() => setViewSortOpen(false)}
      />
    </>
  );
}

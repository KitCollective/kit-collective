import {
  ADMIN_STAMDATA_LIST_ENTITY_TYPES,
  type AdminFilterOptions,
  type AdminStamdataRow,
  adminFilterOptionsSchema,
  adminStamdataListSchema,
} from "@kit/api-contract";

import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { CatalogMark } from "../components/CatalogMark.js";
import { FiltersSheet } from "../components/FiltersSheet.js";
import { HeaderSearch } from "../components/HeaderSearch.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { PAGE_SIZE, pageParams } from "../components/TablePagination.js";

type MasterDataTable = (typeof ADMIN_STAMDATA_LIST_ENTITY_TYPES)[number];

function tableLabel(table: MasterDataTable): string {
  switch (table) {
    case "club":
      return "Clubs";
    case "league":
      return "Leagues";
    case "player":
      return "Players";
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

function tableSearchPlaceholder(table: MasterDataTable): string {
  switch (table) {
    case "club":
      return "Search clubs";
    case "league":
      return "Search leagues";
    case "player":
      return "Search players";
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

function filterFacets(table: MasterDataTable): Array<"country" | "league"> {
  switch (table) {
    case "league":
      return ["country"];
    case "club":
    case "player":
      return ["country", "league"];
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

function ids(value: string | null): string[] | undefined {
  return value ? value.split(",") : undefined;
}

/** One Master Data table per place (ticket 41); without `table` the old tabs pick it. */
export function MasterDataPage({ table: placeTable }: { table?: MasterDataTable } = {}) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const { params: address, page, q, change } = useListAddress();
  const table =
    placeTable ?? oneOf(ADMIN_STAMDATA_LIST_ENTITY_TYPES, address.get("table")) ?? "club";
  const countryIds = address.get("countryIds");
  const leagueIds = address.get("leagueIds");
  const filters = useMemo(
    () => ({ countryIds: ids(countryIds), leagueIds: ids(leagueIds) }),
    [countryIds, leagueIds],
  );
  const [filterOptions, setFilterOptions] = useState<AdminFilterOptions | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);

  // A filter that this table does not have stays chosen for the tables that do.
  const applied = useMemo(() => {
    const facets = filterFacets(table);
    return {
      countryIds: facets.includes("country") ? filters.countryIds : undefined,
      leagueIds: facets.includes("league") ? filters.leagueIds : undefined,
    };
  }, [filters, table]);
  const read = pageParams(page);
  for (const [name, value] of [
    ["q", q],
    ["entityType", table],
    ["countryIds", applied.countryIds?.join(",")],
    ["leagueIds", applied.leagueIds?.join(",")],
  ] as const) {
    if (value) {
      read.set(name, value);
    }
  }
  const {
    data: rows,
    error,
    loading,
  } = useApiResource(`/admin/catalog/stamdata?${read}`, adminStamdataListSchema, {
    failure: "Failed to load master data",
  });

  useEffect(() => {
    if (rows) {
      setFocusedRowIndex(0);
    }
  }, [rows]);

  useEffect(() => {
    if (!token) {
      return;
    }
    apiFetch<AdminFilterOptions>("/admin/catalog/filter-options", { token })
      .then((body) => setFilterOptions(adminFilterOptionsSchema.parse(body)))
      .catch(() => setFilterOptions(null));
  }, [token]);

  // A search belongs to the table it was typed for.
  function showTable(next: MasterDataTable) {
    change({ set: { table: next, q: null } });
    setFocusedRowIndex(0);
  }

  function clearFilters() {
    change({ set: { q: null, countryIds: null, leagueIds: null } });
  }

  function openRow(row: AdminStamdataRow) {
    if (row.entityType === "club") {
      navigate(`/stamdata/clubs/${row.id}`);
      return;
    }
    if (row.entityType === "league") {
      navigate(`/stamdata/leagues/${row.id}`);
      return;
    }
    if (row.entityType === "player") {
      navigate(`/stamdata/players/${row.id}`);
    }
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    row: AdminStamdataRow,
    rowIndex: number,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openRow(row);
      return;
    }

    const rowElements = event.currentTarget.parentElement?.children;
    if (!rowElements) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = rowIndex + 1;
      const next = rowElements.item(nextIndex);
      if (next instanceof HTMLTableRowElement) {
        setFocusedRowIndex(nextIndex);
        next.focus();
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      const previousIndex = rowIndex - 1;
      const previous = rowElements.item(previousIndex);
      if (previous instanceof HTMLTableRowElement) {
        setFocusedRowIndex(previousIndex);
        previous.focus();
      }
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const currentIndex = ADMIN_STAMDATA_LIST_ENTITY_TYPES.indexOf(table);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = ADMIN_STAMDATA_LIST_ENTITY_TYPES[currentIndex + 1];
      if (next) {
        showTable(next);
      }
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      const previous = ADMIN_STAMDATA_LIST_ENTITY_TYPES[currentIndex - 1];
      if (previous) {
        showTable(previous);
      }
    }
  }

  // Ratchet: ADMIN_STAMDATA_LIST_ENTITY_TYPES must each have navigation in openRow above.
  void ADMIN_STAMDATA_LIST_ENTITY_TYPES;

  const hasCatalogFilters = Boolean(
    (applied.countryIds && applied.countryIds.length > 0) ||
      (applied.leagueIds && applied.leagueIds.length > 0),
  );
  const hasActiveFilters = Boolean(hasCatalogFilters || q);
  const visibleRows = rows?.rows ?? [];
  const total = rows?.total ?? 0;
  const pageStart = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const pageEnd = Math.min((page + 1) * PAGE_SIZE, total);
  const canPrev = page > 0;
  const canNext = pageEnd < total;

  const recordCountLabel = loading
    ? "Loading…"
    : total === 0
      ? `0 ${tableLabel(table).toLowerCase()}`
      : `${pageStart}–${pageEnd} of ${total} ${tableLabel(table).toLowerCase()}`;

  return (
    <div className="list-page">
      <HeaderSearch
        key={table}
        label={tableSearchPlaceholder(table)}
        value={q}
        onSearch={(next) => change({ set: { q: next || null }, replace: true })}
      />
      <div className="toolbar toolbar--table">
        {placeTable ? null : (
          <div
            className="toolbar-tabs"
            role="tablist"
            aria-label="Master Data tables"
            onKeyDown={handleTabKeyDown}
          >
            {ADMIN_STAMDATA_LIST_ENTITY_TYPES.map((entityType) => (
              <button
                key={entityType}
                type="button"
                className="top-tab"
                role="tab"
                aria-selected={table === entityType}
                tabIndex={table === entityType ? 0 : -1}
                onClick={() => showTable(entityType)}
              >
                {tableLabel(entityType)}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="icon-btn icon-btn--toolbar"
          aria-label={hasCatalogFilters ? "Filters on" : "Filters"}
          aria-pressed={hasCatalogFilters}
          onClick={() => setFiltersOpen(true)}
        >
          <FilterIcon />
        </button>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="data-table-mark" scope="col">
                Mark
              </th>
              <th scope="col">Name</th>
              <th scope="col">Country</th>
              {table === "player" ? <th scope="col">Born</th> : null}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={table === "player" ? 4 : 3}>
                  <div className="empty-state data-table-empty">Loading master data…</div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={table === "player" ? 4 : 3}>
                  <div className="empty-state data-table-empty">Could not be loaded.</div>
                </td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={table === "player" ? 4 : 3}>
                  <div className="empty-state data-table-empty">
                    <h2>No records match</h2>
                    <p>Try a different search or clear your filters.</p>
                    {hasActiveFilters ? (
                      <button type="button" className="btn btn-tertiary" onClick={clearFilters}>
                        Clear filters
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIndex) => (
                <tr
                  key={`${row.entityType}:${row.id}`}
                  tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                  onClick={() => openRow(row)}
                  onFocus={() => setFocusedRowIndex(rowIndex)}
                  onKeyDown={(event) => handleRowKeyDown(event, row, rowIndex)}
                >
                  <td className="data-table-mark">
                    <CatalogMark
                      markPath={row.markPath}
                      monogram={row.monogram ?? "?"}
                      token={token}
                    />
                  </td>
                  <td className="data-table-primary">{row.label}</td>
                  <td className="data-table-meta">{row.countryLabel ?? "—"}</td>
                  {table === "player" ? (
                    <td className="data-table-mono">{row.dateOfBirth ?? "—"}</td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="table-pagination">
        <span className="record-count" aria-live="polite">
          {recordCountLabel}
        </span>
        <div className="table-pagination-actions">
          <button
            type="button"
            className="btn btn-tertiary"
            disabled={!canPrev || loading}
            onClick={() => change({ page: page - 1 })}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-tertiary"
            disabled={!canNext || loading}
            onClick={() => change({ page: page + 1 })}
          >
            Next
          </button>
        </div>
      </div>

      {filterOptions ? (
        <FiltersSheet
          open={filtersOpen}
          options={filterOptions}
          value={filters}
          facets={filterFacets(table)}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            change({
              set: {
                countryIds: next.countryIds?.join(",") ?? null,
                leagueIds: next.leagueIds?.join(",") ?? null,
              },
            });
          }}
        />
      ) : null}
    </div>
  );
}

function FilterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 3.5h11L9.75 8.25v3.5L6.25 13.5V8.25L2.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

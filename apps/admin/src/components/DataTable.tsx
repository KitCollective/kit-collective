import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { CountryName } from "./Flag.js";
import { Menu, type MenuItem } from "./Menu.js";

export type SortState = { key: string; direction: "asc" | "desc" } | null;

/** A column's filter: its values with their row counts, and which are chosen (ticket 44). */
export type DataTableFilter = {
  key: string;
  label: string;
  /** `flag`: a country's ISO 3166 code, shown as its flag before the name (Admin 2.0 · 5). */
  values: readonly { value: string; label: string; count: number; flag?: string | null }[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
};

/**
 * A filter's values from its facet, with every chosen value kept: the API leaves a value with
 * no rows out of its facet, and a chosen one must still show by its name, with 0 rows.
 */
export function facetValues<T extends string>(
  facets: readonly { value: T; count: number }[] | undefined,
  selected: readonly T[],
  label: (value: T) => string,
): DataTableFilter["values"] {
  const counted = facets ?? [];
  return [
    ...counted,
    ...selected
      .filter((value) => !counted.some((facet) => facet.value === value))
      .map((value) => ({ value, count: 0 })),
  ].map((facet) => ({ value: facet.value, label: label(facet.value), count: facet.count }));
}

export type DataTableColumn<Row> = {
  key: string;
  header: string;
  /** The API's sort for this column; a column without one is not sortable. */
  sortKey?: string;
  numeric?: boolean;
  /** The identity column: always shown. */
  identity?: boolean;
  /** `mark` highlights the current search in a piece of text. */
  cell: (row: Row, mark: (text: string) => ReactNode) => ReactNode;
};

const SEARCH_PAUSE_MS = 300;

/** A row's menu; a row with no actions has none (ticket 48: a closed proposal). */
function RowMenu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  return items.length > 0 ? <Menu label={label} items={items} /> : null;
}

/** Highlights each case-insensitive occurrence of `term` in `text`. */
export function markMatches(text: string, term: string): ReactNode {
  const needle = term.trim().toLowerCase();
  if (!needle) {
    return text;
  }
  const parts: ReactNode[] = [];
  const haystack = text.toLowerCase();
  let from = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    if (at > from) {
      parts.push(text.slice(from, at));
    }
    parts.push(<mark key={at}>{text.slice(at, at + needle.length)}</mark>);
    from = at + needle.length;
    at = haystack.indexOf(needle, from);
  }
  if (from < text.length) {
    parts.push(text.slice(from));
  }
  return parts;
}

/** Ascending, then descending, then unsorted (docs/design-system.md, Revision 2026-12-04). */
export function nextSort(current: SortState, key: string): SortState {
  if (current?.key !== key) {
    return { key, direction: "asc" };
  }
  return current.direction === "asc" ? { key, direction: "desc" } : null;
}

/** "1–25 of 140 · filtered from 312". */
export function footerText(
  page: number,
  pageSize: number,
  total: number,
  totalAll: number,
  noun: string,
): string {
  const filtered = total === totalAll ? "" : ` · filtered from ${totalAll}`;
  if (total === 0) {
    return `0 ${noun}${filtered}`;
  }
  const start = page * pageSize + 1;
  if (start > total) {
    // A page whose rows are gone: nothing here, and Previous leads back.
    return `0 of ${total}${filtered}`;
  }
  const end = Math.min(total, (page + 1) * pageSize);
  return `${start}–${end} of ${total}${filtered}`;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** A list with no search: the empty term, sent nowhere. */
const NO_SEARCH = { value: "", placeholder: "", onChange: () => {} };

/**
 * The Admin 2.0 data table (docs/design-system.md, Revision 2026-12-04; ticket 43): search with the
 * match highlighted, a sortable header, hidden columns, density, a footer of matched and total
 * rows, the keyboard (`/`, ↑ ↓, ↵) and a menu per row. Paging, search and sort are the server's.
 */
export function DataTable<Row>({
  label,
  noun,
  columns,
  rows,
  rowKey,
  rowLabel,
  onOpen,
  menu,
  loading,
  error,
  onRetry,
  search: searchProp,
  sort,
  onSort,
  page,
  pageSize,
  total,
  totalAll,
  onPage,
  above,
  empty,
  filters = [],
  onClearFilters,
}: {
  label: string;
  noun: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[] | null;
  rowKey: (row: Row) => string;
  rowLabel: (row: Row) => string;
  /** Opens a row's record page; without it the rows do not open (a list with no record page). */
  onOpen?: (row: Row) => void;
  menu?: (row: Row) => readonly MenuItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Left out for a list the API cannot search: no field, and `/` does nothing. */
  search?: { value: string; placeholder: string; onChange: (value: string) => void };
  sort: SortState;
  onSort: (next: SortState) => void;
  page: number;
  pageSize: number;
  total: number;
  totalAll: number;
  onPage: (page: number) => void;
  above?: ReactNode;
  empty: { title: string; body: string };
  filters?: readonly DataTableFilter[];
  onClearFilters?: () => void;
}) {
  const search = searchProp ?? NO_SEARCH;
  const [typed, setTyped] = useState(search.value);
  const sent = useRef(search.value);
  const sendSearch = useRef(search.onChange);
  sendSearch.current = search.onChange;
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  /** Which filter list is open: `columns` for the list of filters, or one filter's key. */
  const [filterOpen, setFilterOpen] = useState<string | null>(null);
  const active = filters.filter((filter) => filter.selected.length > 0);
  const openFilter = filters.find((filter) => filter.key === filterOpen);
  const filtersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (filterOpen === null) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (filtersRef.current && target instanceof Node && !filtersRef.current.contains(target)) {
        setFilterOpen(null);
      }
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setFilterOpen(null);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filterOpen]);
  const [focused, setFocused] = useState(0);
  const shown = columns.filter((column) => !hidden.has(column.key));
  const span = shown.length + (menu ? 1 : 0);
  const term = search.value;

  useEffect(() => {
    // Changed from outside: Back, or Clear search.
    if (search.value !== sent.current) {
      sent.current = search.value;
      setTyped(search.value);
    }
  }, [search.value]);

  useEffect(() => {
    const next = typed.trim();
    if (next === sent.current) {
      return;
    }
    const timer = setTimeout(() => {
      sent.current = next;
      sendSearch.current(next);
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "/" && !isTyping(event.target) && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function clearSearch() {
    setTyped("");
    sent.current = "";
    search.onChange("");
  }

  function toggleColumn(key: string) {
    const next = new Set(hidden);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
      // Hiding the sorted column clears the sort.
      const column = columns.find((candidate) => candidate.key === key);
      if (sort && column?.sortKey === sort.key) {
        onSort(null);
      }
    }
    setHidden(next);
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: Row, index: number) {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen?.(row);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = index + (event.key === "ArrowDown" ? 1 : -1);
      const target = bodyRef.current?.querySelectorAll<HTMLTableRowElement>("tr[data-row]")[next];
      if (target) {
        setFocused(next);
        target.focus();
      }
    }
  }

  function onRowClick(event: MouseEvent<HTMLTableRowElement>, row: Row) {
    if (event.target instanceof Element && event.target.closest(".menu")) {
      return;
    }
    onOpen?.(row);
  }

  let body: ReactNode;
  if (error) {
    body = (
      <tr>
        <td colSpan={span}>
          <div className="data-table-message" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn-ghost" onClick={onRetry}>
              Retry
            </button>
          </div>
        </td>
      </tr>
    );
  } else if (rows && rows.length === 0 && !loading && total === 0) {
    body = (
      <tr>
        <td colSpan={span}>
          {term ? (
            <div className="empty-state data-table-empty">
              <h2>{`No ${noun} match “${term}”`}</h2>
              <button type="button" className="btn btn-secondary" onClick={clearSearch}>
                Clear search
              </button>
            </div>
          ) : (
            <div className="empty-state data-table-empty">
              <h2>{empty.title}</h2>
              <p>{empty.body}</p>
            </div>
          )}
        </td>
      </tr>
    );
  } else {
    body = (rows ?? []).map((row, index) => (
      <tr
        key={rowKey(row)}
        data-row
        className={onOpen ? undefined : "data-table-row--static"}
        tabIndex={index === focused ? 0 : -1}
        aria-label={rowLabel(row)}
        onFocus={() => setFocused(index)}
        onClick={(event) => onRowClick(event, row)}
        onKeyDown={(event) => onRowKeyDown(event, row, index)}
      >
        {shown.map((column) => (
          <td
            key={column.key}
            className={column.numeric ? "data-table-numeric data-table-mono" : undefined}
          >
            {column.cell(row, (text) => markMatches(text, term))}
          </td>
        ))}
        {menu ? (
          <td className="data-table-row-actions">
            <RowMenu label={`Actions for ${rowLabel(row)}`} items={menu(row)} />
          </td>
        ) : null}
      </tr>
    ));
  }

  return (
    <div className="data-table-block">
      {above}
      <div className="toolbar data-table-toolbar">
        {searchProp ? (
          <label className="data-table-search">
            <span className="sr-only">{search.placeholder}</span>
            <input
              ref={searchRef}
              className="search-field"
              type="search"
              placeholder={search.placeholder}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  clearSearch();
                }
              }}
            />
            {typed ? null : <kbd className="data-table-search-hint">/</kbd>}
          </label>
        ) : null}
        {filters.length > 0 ? (
          <div className="data-table-filters" ref={filtersRef}>
            <div className="menu">
              <button
                type="button"
                className="btn btn-secondary"
                aria-haspopup="menu"
                aria-expanded={filterOpen !== null}
                onClick={() => setFilterOpen((open) => (open === "columns" ? null : "columns"))}
              >
                Filter
              </button>
              {filterOpen === "columns" ? (
                <div className="menu-list menu-list--start" role="menu" aria-label="Filter by">
                  {filters.map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      role="menuitem"
                      className="menu-item"
                      onClick={() => setFilterOpen(filter.key)}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {openFilter ? (
                <div
                  className="menu-list menu-list--start"
                  role="menu"
                  aria-label={openFilter.label}
                >
                  {openFilter.values.map((option) => {
                    const chosen = openFilter.selected.includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitemcheckbox"
                        className="menu-item menu-item--count"
                        aria-checked={chosen}
                        onClick={() =>
                          openFilter.onChange(
                            chosen
                              ? openFilter.selected.filter((value) => value !== option.value)
                              : [...openFilter.selected, option.value],
                          )
                        }
                      >
                        {option.flag === undefined ? (
                          <span>{option.label}</span>
                        ) : (
                          <CountryName code={option.flag} name={option.label} />
                        )}
                        <span className="menu-item-count">{option.count}</span>
                      </button>
                    );
                  })}
                  {openFilter.values.length === 0 ? (
                    <p className="menu-item-hint">No values in these rows.</p>
                  ) : null}
                </div>
              ) : null}
            </div>
            {active.map((filter) => (
              <span key={filter.key} className="filter-token">
                <button
                  type="button"
                  className="filter-token-values"
                  aria-label={`${filter.label}: ${filter.selected
                    .map(
                      (value) =>
                        filter.values.find((option) => option.value === value)?.label ?? value,
                    )
                    .join(", ")}`}
                  onClick={() => setFilterOpen(filter.key)}
                >
                  <span className="filter-token-field">{filter.label}</span>
                  {filter.selected.map((value, index) => {
                    const option = filter.values.find((entry) => entry.value === value);
                    const name = option?.label ?? value;
                    return (
                      <Fragment key={value}>
                        {index > 0 ? ", " : null}
                        {option?.flag === undefined ? (
                          name
                        ) : (
                          <CountryName code={option.flag} name={name} />
                        )}
                      </Fragment>
                    );
                  })}
                </button>
                <button
                  type="button"
                  className="filter-token-remove"
                  aria-label={`Remove the ${filter.label} filter`}
                  onClick={() => filter.onChange([])}
                >
                  ×
                </button>
              </span>
            ))}
            {active.length >= 2 && onClearFilters ? (
              <button type="button" className="btn btn-ghost" onClick={onClearFilters}>
                Clear all
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="data-table-tools">
          <div className="menu">
            <button
              type="button"
              className="icon-btn"
              aria-label="Columns"
              aria-haspopup="menu"
              aria-expanded={columnsOpen}
              onClick={() => setColumnsOpen((open) => !open)}
            >
              <span aria-hidden="true">▥</span>
            </button>
            {columnsOpen ? (
              <div className="menu-list" role="menu" aria-label="Columns">
                {columns.map((column) => (
                  <button
                    key={column.key}
                    type="button"
                    role="menuitemcheckbox"
                    className="menu-item"
                    aria-checked={!hidden.has(column.key)}
                    aria-disabled={column.identity === true}
                    onClick={() => {
                      if (!column.identity) {
                        toggleColumn(column.key);
                      }
                    }}
                  >
                    {column.header}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Compact rows"
            aria-pressed={compact}
            onClick={() => setCompact((value) => !value)}
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </div>

      <div className="data-table-wrap">
        <table
          className={`data-table${loading ? " data-table--loading" : ""}`}
          data-density={compact ? "compact" : "regular"}
          aria-label={label}
          aria-busy={loading}
        >
          <thead>
            <tr>
              {shown.map((column) => {
                const sorted = sort && column.sortKey === sort.key ? sort.direction : null;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.numeric ? "data-table-numeric" : undefined}
                    aria-sort={
                      sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined
                    }
                  >
                    {column.sortKey ? (
                      <button
                        type="button"
                        className="data-table-sort"
                        data-sorted={sorted ?? undefined}
                        onClick={() => {
                          if (column.sortKey) {
                            onSort(nextSort(sort, column.sortKey));
                          }
                        }}
                      >
                        {column.header}
                        <span className="data-table-sort-arrow" aria-hidden="true">
                          {sorted === "desc" ? "↓" : "↑"}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
              {menu ? <th scope="col" aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody ref={bodyRef}>{body}</tbody>
        </table>
      </div>

      <div className="table-pagination">
        <p className="record-count">{footerText(page, pageSize, total, totalAll, noun)}</p>
        <div className="table-pagination-actions">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={page === 0 || loading}
            onClick={() => onPage(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={(page + 1) * pageSize >= total || loading}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

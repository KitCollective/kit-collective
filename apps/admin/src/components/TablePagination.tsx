export const PAGE_SIZE = 50;

/** Page within a scope (a table and its search): a new scope starts at page 0. */
export type ScopedPage = { scope: string; page: number };

export function pageInScope(state: ScopedPage, scope: string): number {
  return state.scope === scope ? state.page : 0;
}

export function pageParams(page: number): URLSearchParams {
  return new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
}

/** The last page that has rows; 0 for an empty list. */
export function lastPage(total: number): number {
  return Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
}

export function TablePagination({
  label,
  page,
  list,
  loading,
  onPage,
}: {
  label: string;
  page: number;
  list: { total: number; rows: unknown[] } | null;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  const total = list?.total ?? 0;
  const shown = list?.rows.length ?? 0;
  const start = page * PAGE_SIZE;

  function rangeLabel(): string {
    if (loading) {
      return "Loading…";
    }
    if (total === 0) {
      return `0 ${label}`;
    }
    return shown === 0
      ? `0 of ${total} ${label}`
      : `${start + 1}–${start + shown} of ${total} ${label}`;
  }

  return (
    <div className="table-pagination">
      <span className="record-count" aria-live="polite">
        {rangeLabel()}
      </span>
      <div className="table-pagination-actions">
        <button
          type="button"
          className="btn btn-tertiary"
          disabled={page === 0 || loading}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-tertiary"
          disabled={start + PAGE_SIZE >= total || loading}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

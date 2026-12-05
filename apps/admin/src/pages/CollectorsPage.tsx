import {
  type AdminCollectorJerseyIndexRow,
  adminCollectorJerseyIndexSchema,
  adminCollectorListSchema,
} from "@kit/api-contract";
import { type KeyboardEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { HeaderSearch } from "../components/HeaderSearch.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import { AuditTable } from "./AuditTable.js";
import { CollectorsTable } from "./CollectorsTable.js";
import { ConversationsTable } from "./ConversationsTable.js";
import { ReportsTable } from "./ReportsTable.js";

const USER_DATA_TABLES = ["user", "jersey", "audit", "reports", "conversations"] as const;

export type UserDataTable = (typeof USER_DATA_TABLES)[number];

function tableLabel(table: UserDataTable): string {
  switch (table) {
    case "user":
      return "Users";
    case "jersey":
      return "Jerseys";
    case "audit":
      return "Audit";
    case "reports":
      return "Reports";
    case "conversations":
      return "Conversations";
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

/** What the search field says; null for a table the API cannot search. */
function tableSearchPlaceholder(table: UserDataTable): string | null {
  switch (table) {
    case "user":
      // The Collectors table has its own search (ticket 43).
      return null;
    case "jersey":
      return "Search jerseys";
    case "audit":
    case "reports":
      return null;
    case "conversations":
      return "Search by handle";
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

function columnCount(table: UserDataTable): number {
  switch (table) {
    case "user":
      return 5;
    case "jersey":
      return 5;
    case "audit":
    case "reports":
    case "conversations":
      return 6;
    default: {
      const exhaustive: never = table;
      return exhaustive;
    }
  }
}

/**
 * A place's User Data tables (ticket 41: Reports, Conversations, Jerseys, Audit). Without `tables` the
 * page shows every table behind chips, as the old User Data place did.
 */
export function CollectorsPage({ tables }: { tables?: readonly UserDataTable[] } = {}) {
  const { openReports } = useAdminChrome();
  const { token } = useAuth();
  const navigate = useNavigate();
  const { params: address, page, q: addressSearch, change } = useListAddress();
  const shownTables = tables ?? USER_DATA_TABLES;
  const table = oneOf(shownTables, address.get("table")) ?? shownTables[0] ?? "user";
  const searchLabel = tableSearchPlaceholder(table);
  const q = searchLabel ? addressSearch : "";
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);
  function pathOf(shown: UserDataTable, path: string): string | null {
    if (table !== shown) {
      return null;
    }
    const params = pageParams(page);
    if (q) {
      params.set("q", q);
    }
    return `${path}?${params}`;
  }

  const lists = {
    // The Collectors table reads its own list (ticket 43).
    user: useApiResource(null, adminCollectorListSchema, { failure: "Failed to load users" }),
    jersey: useApiResource(
      pathOf("jersey", "/admin/collectors/jerseys"),
      adminCollectorJerseyIndexSchema,
      { failure: "Failed to load jerseys" },
    ),
  };
  // The Audit, Reports and Conversations tables read their own lists.
  const {
    data: list,
    error,
    loading,
  } = table === "audit" || table === "reports" || table === "conversations"
    ? { data: null, error: null, loading: false }
    : lists[table];
  const jerseys = lists.jersey.data;

  useEffect(() => {
    if (list) {
      setFocusedRowIndex(0);
    }
  }, [list]);

  function openJersey(row: AdminCollectorJerseyIndexRow) {
    navigate(`/collectors/${row.userId}/jerseys/${row.id}`);
  }

  function handleJerseyRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    row: AdminCollectorJerseyIndexRow,
    rowIndex: number,
  ) {
    handleRowKeyDown(event, rowIndex, () => openJersey(row));
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    rowIndex: number,
    activate: () => void,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate();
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

  const columns = columnCount(table);
  return (
    <div className="list-page">
      {searchLabel ? (
        <HeaderSearch
          key={table}
          label={searchLabel}
          value={q}
          onSearch={(next) => change({ set: { q: next || null }, replace: true })}
        />
      ) : null}
      <div className="toolbar">
        {shownTables.length > 1 ? (
          <fieldset className="chip-group toolbar-chips">
            <legend className="chip-group-legend">User Data tables</legend>
            {shownTables.map((entityType) => (
              <button
                key={entityType}
                type="button"
                className="chip"
                aria-pressed={table === entityType}
                aria-label={
                  entityType === "reports" && openReports
                    ? `${tableLabel(entityType)}, ${openReports} open`
                    : undefined
                }
                onClick={() => {
                  // A search belongs to the table it was typed for.
                  change({ set: { table: entityType, q: null } });
                  setFocusedRowIndex(0);
                }}
              >
                {tableLabel(entityType)}
                {entityType === "reports" && openReports ? (
                  <span className="count-badge count-badge--inline" aria-hidden="true">
                    {openReports}
                  </span>
                ) : null}
              </button>
            ))}
            {tables ? null : (
              <button
                type="button"
                className="chip"
                aria-pressed={false}
                onClick={() => navigate("/offer")}
              >
                Offers
              </button>
            )}
          </fieldset>
        ) : null}
      </div>

      {table === "user" ? (
        <CollectorsTable />
      ) : table === "audit" ? (
        <AuditTable />
      ) : table === "reports" ? (
        <ReportsTable />
      ) : table === "conversations" ? (
        <ConversationsTable />
      ) : (
        <>
          {error ? <div className="banner-error">{error}</div> : null}

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                {table === "jersey" ? (
                  <tr>
                    <th className="data-table-mark" scope="col">
                      Thumb
                    </th>
                    <th scope="col">Club</th>
                    <th scope="col">Season</th>
                    <th scope="col">Type</th>
                    <th scope="col">User</th>
                  </tr>
                ) : null}
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        Loading {tableLabel(table).toLowerCase()}…
                      </div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">Could not be loaded.</div>
                    </td>
                  </tr>
                ) : table === "jersey" && (!jerseys || jerseys.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>{q ? "No jerseys match" : "No jerseys yet"}</h2>
                        <p>
                          {q
                            ? "Try a different search."
                            : "Saved collector jerseys will appear here."}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : jerseys ? (
                  jerseys.rows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                      onClick={() => openJersey(row)}
                      onFocus={() => setFocusedRowIndex(rowIndex)}
                      onKeyDown={(event) => handleJerseyRowKeyDown(event, row, rowIndex)}
                    >
                      <td className="data-table-mark">
                        {row.photoPath && token ? (
                          <span className="thumb-slot">
                            <AuthenticatedImage path={row.photoPath} token={token} />
                          </span>
                        ) : (
                          <span className="thumb-slot" aria-hidden />
                        )}
                      </td>
                      <td className="data-table-primary">{row.clubLabel || "—"}</td>
                      <td className="data-table-mono">{row.seasonLabel}</td>
                      <td className="data-table-mono">{row.type}</td>
                      <td className="data-table-meta">{row.userEmail}</td>
                    </tr>
                  ))
                ) : null}
              </tbody>
            </table>
          </div>

          <TablePagination
            label={tableLabel(table).toLowerCase()}
            page={page}
            list={list}
            loading={loading}
            onPage={(next) => change({ page: next })}
          />
        </>
      )}
    </div>
  );
}

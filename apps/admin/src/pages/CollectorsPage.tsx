import {
  type AdminCollectorJerseyIndexRow,
  type AdminCollectorRow,
  type AdminVisionImproveRow,
  type AdminVisionLabelFieldHits,
  type AdminVisionLabelIdentity,
  type AdminVisionLabelRow,
  adminAuthEventsSchema,
  adminCollectorJerseyIndexSchema,
  adminCollectorListSchema,
  adminVisionImproveRowSchema,
  adminVisionImprovesSchema,
  adminVisionLabelsSchema,
  authSecurityDetectionsSchema,
  VISION_EVAL_CLASSES,
  VISION_EVAL_FIELD_HIT_KEYS,
  VISION_USER_ACTIONS,
  type VisionEvalClass,
  type VisionUserAction,
} from "@kit/api-contract";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { HeaderSearch } from "../components/HeaderSearch.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { Sheet } from "../components/Sheet.js";
import { lastPage, pageParams, TablePagination } from "../components/TablePagination.js";
import { useToast } from "../components/Toast.js";
import { AuditTable } from "./AuditTable.js";
import { formatAuthDateTime, formatAuthEventKind } from "./auth-event-labels.js";
import { ConversationsTable } from "./ConversationsTable.js";
import { ReportsTable } from "./ReportsTable.js";

const USER_DATA_TABLES = [
  "user",
  "jersey",
  "auth-events",
  "auth-security",
  "vision-labels",
  "vision-improve",
  "audit",
  "reports",
  "conversations",
] as const;

const FIELD_HIT_ORDER = VISION_EVAL_FIELD_HIT_KEYS;

export type UserDataTable = (typeof USER_DATA_TABLES)[number];

function tableLabel(table: UserDataTable): string {
  switch (table) {
    case "user":
      return "Users";
    case "jersey":
      return "Jerseys";
    case "auth-events":
      return "Auth events";
    case "auth-security":
      return "Auth security";
    case "vision-labels":
      return "Vision labels";
    case "vision-improve":
      return "Vision improve";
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
      return "Search users";
    case "jersey":
      return "Search jerseys";
    case "auth-events":
    case "auth-security":
    case "vision-labels":
    case "vision-improve":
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
    case "auth-events":
      return 4;
    case "auth-security":
      return 4;
    case "vision-labels":
      return 7;
    case "vision-improve":
      return 6;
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

function titleCaseToken(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function formatEvalClass(value: VisionEvalClass): string {
  return titleCaseToken(value);
}

function formatUserAction(value: VisionUserAction | null): string {
  return value == null ? "—" : titleCaseToken(value);
}

function formatIdentityLabels(identity: AdminVisionLabelIdentity): string {
  const parts = [
    identity.clubLabel,
    identity.nationalTeamLabel,
    identity.seasonLabel,
    identity.type,
    identity.catalogKitLabel,
    identity.playerLabel,
    identity.patchLabel,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function formatFieldHits(hits: AdminVisionLabelFieldHits): string {
  const labels = FIELD_HIT_ORDER.filter((key) => hits[key]).map((key) =>
    key === "catalogKitId" ? "kit" : key,
  );
  return labels.length > 0 ? labels.join(" · ") : "—";
}

function formatHitRateCaption(caption: string): string {
  return caption.startsWith("Hit rate") ? caption : `Hit rate ${caption}`;
}

function formatLatency(latencyMs: number | null | undefined): string {
  return latencyMs == null ? "—" : `${latencyMs} ms`;
}

/** Asks the API to pull Sentinel. Answers why it failed, or null. */
async function refreshAuthSecurity(token: string): Promise<string | null> {
  try {
    await apiFetch("/admin/auth/security/refresh", { token, method: "POST" });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "The request failed.";
  }
}

/**
 * A place's User Data tables (ticket 41: Reports, Security, Vision Matcher …). Without `tables` the
 * page shows every table behind chips, as the old User Data place did.
 */
export function CollectorsPage({ tables }: { tables?: readonly UserDataTable[] } = {}) {
  const { openReports } = useAdminChrome();
  const { token } = useAuth();
  const navigate = useNavigate();
  const { params: address, page, q: addressSearch, change } = useListAddress();
  const shownTables = tables ?? USER_DATA_TABLES;
  const table = oneOf(shownTables, address.get("table")) ?? shownTables[0] ?? "user";
  const classFilter = oneOf(VISION_EVAL_CLASSES, address.get("class")) ?? "";
  const userActionFilter = oneOf(VISION_USER_ACTIONS, address.get("action")) ?? "";
  const searchLabel = tableSearchPlaceholder(table);
  const q = searchLabel ? addressSearch : "";
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);
  const [pendingImproveId, setPendingImproveId] = useState<string | null>(null);
  // The proposal and decision the Sheet asks about (ticket 42).
  const [deciding, setDeciding] = useState<{
    row: AdminVisionImproveRow;
    action: "apply" | "dismiss";
  } | null>(null);
  const toast = useToast();
  const [improveFailure, setImproveFailure] = useState<string | null>(null);
  const [improveDecisions, setImproveDecisions] = useState(0);
  const [refreshFailure, setRefreshFailure] = useState<string | null>(null);
  // One refresh per opening of the Auth security tab, whatever re-reads follow.
  const securityRefresh = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    if (table !== "auth-security") {
      securityRefresh.current = null;
      setRefreshFailure(null);
    }
  }, [table]);

  function pathOf(shown: UserDataTable, path: string): string | null {
    if (table !== shown) {
      return null;
    }
    const params = pageParams(page);
    if (q) {
      params.set("q", q);
    }
    if (table === "vision-labels" && classFilter) {
      params.set("class", classFilter);
    }
    if (table === "vision-labels" && userActionFilter) {
      params.set("user_action", userActionFilter);
    }
    return `${path}?${params}`;
  }

  const lists = {
    user: useApiResource(pathOf("user", "/admin/collectors"), adminCollectorListSchema, {
      failure: "Failed to load users",
    }),
    jersey: useApiResource(
      pathOf("jersey", "/admin/collectors/jerseys"),
      adminCollectorJerseyIndexSchema,
      { failure: "Failed to load jerseys" },
    ),
    "auth-events": useApiResource(
      pathOf("auth-events", "/admin/auth/events"),
      adminAuthEventsSchema,
      { failure: "Failed to load Auth events" },
    ),
    "auth-security": useApiResource(
      pathOf("auth-security", "/admin/auth/security"),
      authSecurityDetectionsSchema,
      {
        failure: "Failed to load Auth security",
        before: async () => {
          if (!token) {
            return;
          }
          securityRefresh.current ??= refreshAuthSecurity(token);
          const refresh = securityRefresh.current;
          const failure = await refresh;
          if (securityRefresh.current === refresh) {
            setRefreshFailure(failure);
          }
        },
      },
    ),
    "vision-labels": useApiResource(
      pathOf("vision-labels", "/admin/vision/labels"),
      adminVisionLabelsSchema,
      { failure: "Failed to load Vision labels" },
    ),
    "vision-improve": useApiResource(
      pathOf("vision-improve", "/admin/vision/improve"),
      adminVisionImprovesSchema,
      { failure: "Failed to load Vision improve", revision: improveDecisions },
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
  const users = lists.user.data;
  const jerseys = lists.jersey.data;
  const authEvents = lists["auth-events"].data;
  const authSecurity = lists["auth-security"].data;
  const visionLabels = lists["vision-labels"].data;
  const visionImprove = lists["vision-improve"].data;

  useEffect(() => {
    if (list) {
      setFocusedRowIndex(0);
    }
  }, [list]);

  // The last row of the last page was decided.
  const pastImproves = visionImprove !== null && page > lastPage(visionImprove.total);
  const lastImprovePage = visionImprove ? lastPage(visionImprove.total) : 0;
  useEffect(() => {
    if (pastImproves) {
      change({ page: lastImprovePage, replace: true });
    }
  }, [pastImproves, lastImprovePage, change]);

  function openUser(row: AdminCollectorRow) {
    navigate(`/collectors/${row.id}`);
  }

  function openJersey(row: AdminCollectorJerseyIndexRow) {
    navigate(`/collectors/${row.userId}/jerseys/${row.id}`);
  }

  function handleUserRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    row: AdminCollectorRow,
    rowIndex: number,
  ) {
    handleRowKeyDown(event, rowIndex, () => openUser(row));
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

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString("en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  const columns = columnCount(table);
  const visionFiltersActive = classFilter !== "" || userActionFilter !== "";

  function filterVisionLabels(filters: {
    evalClass?: VisionEvalClass | "";
    userAction?: VisionUserAction | "";
  }) {
    change({
      set: {
        class: filters.evalClass ?? classFilter,
        action: filters.userAction ?? userActionFilter,
      },
    });
    setFocusedRowIndex(0);
  }

  async function mutateVisionImprove(id: string, action: "apply" | "dismiss") {
    if (!token) {
      return;
    }
    setPendingImproveId(id);
    setImproveFailure(null);
    try {
      const body = await apiFetch(`/admin/vision/improve/${id}/${action}`, {
        token,
        method: "POST",
      });
      if (body !== undefined) {
        adminVisionImproveRowSchema.parse(body);
      }
      setDeciding(null);
      toast.show({
        message: action === "apply" ? "Proposal applied." : "Proposal dismissed.",
        audit: {
          action: action === "apply" ? "vision_improve.applied" : "vision_improve.dismissed",
          targetType: "vision_improve",
          targetId: id,
        },
      });
    } catch (mutateError) {
      setImproveFailure(
        mutateError instanceof Error
          ? mutateError.message
          : action === "apply"
            ? "Failed to apply Vision improve"
            : "Failed to dismiss Vision improve",
      );
    } finally {
      // Also after a refusal: someone else may have decided the row.
      setImproveDecisions((decisions) => decisions + 1);
      setPendingImproveId(null);
    }
  }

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
                  setImproveFailure(null);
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
        {table === "vision-labels" ? (
          <>
            <fieldset className="chip-group toolbar-chips">
              <legend className="chip-group-legend">Class</legend>
              <button
                type="button"
                className="chip"
                aria-pressed={classFilter === ""}
                onClick={() => filterVisionLabels({ evalClass: "" })}
              >
                All classes
              </button>
              {VISION_EVAL_CLASSES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={classFilter === value}
                  onClick={() => filterVisionLabels({ evalClass: value })}
                >
                  {formatEvalClass(value)}
                </button>
              ))}
            </fieldset>
            <fieldset className="chip-group toolbar-chips">
              <legend className="chip-group-legend">User action</legend>
              <button
                type="button"
                className="chip"
                aria-pressed={userActionFilter === ""}
                onClick={() => filterVisionLabels({ userAction: "" })}
              >
                All actions
              </button>
              {VISION_USER_ACTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={userActionFilter === value}
                  onClick={() => filterVisionLabels({ userAction: value })}
                >
                  {formatUserAction(value)}
                </button>
              ))}
            </fieldset>
          </>
        ) : null}
        {table === "vision-labels" && visionLabels ? (
          <span className="record-count">{formatHitRateCaption(visionLabels.hitRateCaption)}</span>
        ) : null}
      </div>

      {table === "audit" ? (
        <AuditTable />
      ) : table === "reports" ? (
        <ReportsTable />
      ) : table === "conversations" ? (
        <ConversationsTable />
      ) : (
        <>
          {error ? <div className="banner-error">{error}</div> : null}
          {refreshFailure ? (
            <div className="banner-error">
              {`Auth security could not be refreshed. ${refreshFailure} These are the detections stored earlier.`}
            </div>
          ) : null}

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                {table === "user" ? (
                  <tr>
                    <th className="data-table-mark" scope="col">
                      Mark
                    </th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th className="data-table-numeric" scope="col">
                      Jerseys
                    </th>
                    <th scope="col">Joined</th>
                  </tr>
                ) : table === "jersey" ? (
                  <tr>
                    <th className="data-table-mark" scope="col">
                      Thumb
                    </th>
                    <th scope="col">Club</th>
                    <th scope="col">Season</th>
                    <th scope="col">Type</th>
                    <th scope="col">User</th>
                  </tr>
                ) : table === "auth-events" ? (
                  <tr>
                    <th scope="col">Kind</th>
                    <th scope="col">User</th>
                    <th scope="col">Provider</th>
                    <th scope="col">When</th>
                  </tr>
                ) : table === "auth-security" ? (
                  <tr>
                    <th scope="col">Kind</th>
                    <th scope="col">Summary</th>
                    <th scope="col">User</th>
                    <th scope="col">When</th>
                  </tr>
                ) : table === "vision-improve" ? (
                  <tr>
                    <th scope="col">Fingerprint</th>
                    <th className="data-table-numeric" scope="col">
                      Count
                    </th>
                    <th scope="col">Suggested</th>
                    <th scope="col">Selected</th>
                    <th scope="col">Last seen</th>
                    <th scope="col">Actions</th>
                  </tr>
                ) : (
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">User action</th>
                    <th scope="col">Suggested</th>
                    <th scope="col">Selected</th>
                    <th className="data-table-numeric" scope="col">
                      Latency
                    </th>
                    <th scope="col">Model</th>
                    <th scope="col">Field hits</th>
                  </tr>
                )}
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
                ) : table === "user" && (!users || users.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>{q ? "No users match" : "No users yet"}</h2>
                        <p>
                          {q ? "Try a different search." : "Registered users will appear here."}
                        </p>
                      </div>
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
                ) : table === "auth-events" && (!authEvents || authEvents.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>No Auth events yet</h2>
                        <p>Login, logout, failure, reset, and provider link will appear here.</p>
                      </div>
                    </td>
                  </tr>
                ) : table === "auth-security" &&
                  (!authSecurity || authSecurity.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>No Auth security detections</h2>
                        <p>Sentinel detections upserted into Postgres will appear here.</p>
                      </div>
                    </td>
                  </tr>
                ) : table === "vision-labels" &&
                  (!visionLabels || visionLabels.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>
                          {visionFiltersActive ? "No Vision labels match" : "No Vision labels yet"}
                        </h2>
                        <p>
                          {visionFiltersActive
                            ? "Try a different class or user action, or clear your filters."
                            : "Identity Vision labels from collector Save will appear here."}
                        </p>
                        {visionFiltersActive ? (
                          <button
                            type="button"
                            className="btn btn-tertiary"
                            onClick={() => filterVisionLabels({ evalClass: "", userAction: "" })}
                          >
                            Clear filters
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : table === "vision-improve" &&
                  (!visionImprove || visionImprove.rows.length === 0) ? (
                  <tr>
                    <td colSpan={columns}>
                      <div className="empty-state data-table-empty">
                        <h2>No Vision improve yet</h2>
                        <p>
                          Alias, coverage, and model proposals from collector Save will appear here.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : table === "user" && users ? (
                  users.rows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                      onClick={() => openUser(row)}
                      onFocus={() => setFocusedRowIndex(rowIndex)}
                      onKeyDown={(event) => handleUserRowKeyDown(event, row, rowIndex)}
                    >
                      <td className="data-table-mark">
                        <span className="monogram-slot">{row.monogram}</span>
                      </td>
                      <td className="data-table-primary">{row.email}</td>
                      <td className="data-table-mono">{row.role}</td>
                      <td className="data-table-mono data-table-numeric">{row.jerseyCount}</td>
                      <td className="data-table-meta">{formatDate(row.createdAt)}</td>
                    </tr>
                  ))
                ) : table === "auth-events" && authEvents ? (
                  authEvents.rows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                      onFocus={() => setFocusedRowIndex(rowIndex)}
                    >
                      <td className="data-table-primary">{formatAuthEventKind(row.kind)}</td>
                      <td className="data-table-mono">{row.userId ?? "—"}</td>
                      <td className="data-table-mono">{row.provider ?? "—"}</td>
                      <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                    </tr>
                  ))
                ) : table === "auth-security" && authSecurity ? (
                  authSecurity.rows.map((row, rowIndex) => (
                    <tr
                      key={row.id}
                      tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                      onFocus={() => setFocusedRowIndex(rowIndex)}
                    >
                      <td className="data-table-primary">{row.kind}</td>
                      <td>{row.summary}</td>
                      <td className="data-table-mono">{row.userId ?? "—"}</td>
                      <td className="data-table-meta">{formatAuthDateTime(row.detectedAt)}</td>
                    </tr>
                  ))
                ) : table === "vision-labels" && visionLabels ? (
                  visionLabels.rows.map((row: AdminVisionLabelRow, rowIndex) => (
                    <tr
                      key={row.jobId}
                      tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                      onFocus={() => setFocusedRowIndex(rowIndex)}
                    >
                      <td className="data-table-primary">{formatEvalClass(row.class)}</td>
                      <td className="data-table-mono">{formatUserAction(row.userAction)}</td>
                      <td>{formatIdentityLabels(row.suggested)}</td>
                      <td>{formatIdentityLabels(row.selected)}</td>
                      <td className="data-table-mono data-table-numeric">
                        {formatLatency(row.latencyMs)}
                      </td>
                      <td className="data-table-mono">{row.model ?? "—"}</td>
                      <td className="data-table-meta">{formatFieldHits(row.fieldHits)}</td>
                    </tr>
                  ))
                ) : table === "vision-improve" && visionImprove ? (
                  visionImprove.rows.map((row: AdminVisionImproveRow, rowIndex) => {
                    const pending = pendingImproveId === row.id;
                    return (
                      <tr
                        key={row.id}
                        tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                        onFocus={() => setFocusedRowIndex(rowIndex)}
                      >
                        <td className="data-table-mono">{row.fingerprint}</td>
                        <td className="data-table-mono data-table-numeric">{row.count}</td>
                        <td>{formatIdentityLabels(row.suggested)}</td>
                        <td>{formatIdentityLabels(row.selected)}</td>
                        <td className="data-table-meta">{formatAuthDateTime(row.lastSeenAt)}</td>
                        <td className="data-table-row-actions">
                          {row.status === "proposed" ? (
                            <div className="data-table-row-actions-cluster">
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={pendingImproveId !== null}
                                aria-busy={pending}
                                aria-label={`Apply ${row.fingerprint}`}
                                onClick={() => {
                                  setImproveFailure(null);
                                  setDeciding({ row, action: "apply" });
                                }}
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                className="btn btn-tertiary"
                                disabled={pendingImproveId !== null}
                                aria-busy={pending}
                                aria-label={`Dismiss ${row.fingerprint}`}
                                onClick={() => {
                                  setImproveFailure(null);
                                  setDeciding({ row, action: "dismiss" });
                                }}
                              >
                                Dismiss
                              </button>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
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
            label={table === "auth-security" ? "detections" : tableLabel(table).toLowerCase()}
            page={page}
            list={list}
            loading={loading}
            onPage={(next) => change({ page: next })}
          />
        </>
      )}

      <Sheet
        open={deciding !== null}
        title={deciding?.action === "dismiss" ? "Dismiss this proposal?" : "Apply this proposal?"}
        description={
          deciding?.action === "dismiss"
            ? "It leaves the open proposals and Vision keeps matching as it does. It is kept in the audit log."
            : "Vision maps what was suggested to what Collectors chose from now on. It is kept in the audit log."
        }
        confirmLabel={deciding?.action === "dismiss" ? "Dismiss" : "Apply"}
        confirmTone="primary"
        confirming={pendingImproveId !== null}
        onClose={() => {
          if (pendingImproveId === null) {
            setDeciding(null);
          }
        }}
        onConfirm={() => {
          if (deciding) {
            void mutateVisionImprove(deciding.row.id, deciding.action);
          }
        }}
      >
        {improveFailure ? <div className="banner-error">{improveFailure}</div> : null}
        {deciding ? <p className="type-mono">{deciding.row.fingerprint}</p> : null}
      </Sheet>
    </div>
  );
}

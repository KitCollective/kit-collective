import {
  type AdminCollectorJerseyList,
  type AdminCollectorUser,
  type AuthEvents,
  adminCollectorJerseyListSchema,
  adminCollectorUserSchema,
  authEventsSchema,
  type Entitlement,
  grantCompResponseSchema,
} from "@kit/api-contract";
import { type KeyboardEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { BackLink } from "../components/BackLink.js";
import { ConfirmSheet } from "../components/ConfirmSheet.js";
import { GrantCompSheet } from "../components/GrantCompSheet.js";
import {
  PAGE_SIZE,
  pageInScope,
  pageParams,
  type ScopedPage,
  TablePagination,
} from "../components/TablePagination.js";
import { formatAuthDateTime, formatAuthEventKind } from "./auth-event-labels.js";

function formatEntitlementSource(source: Entitlement["source"]): string {
  return source ?? "none";
}

function formatEntitlementExpires(expires: Entitlement["expires"]): string {
  if (!expires) {
    return "—";
  }
  return new Date(expires).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function toLocalDatetime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultGrantCompExpiresLocal(): string {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  return toLocalDatetime(date);
}

function localDatetimeToIso(value: string): string {
  return new Date(value).toISOString();
}

export function CollectorUserDrillPage() {
  const { userId } = useParams();
  const { token, user: currentUser } = useAuth();
  const navigate = useNavigate();
  const [collector, setCollector] = useState<AdminCollectorUser | null>(null);
  const [jerseys, setJerseys] = useState<AdminCollectorJerseyList | null>(null);
  const [jerseysLoading, setJerseysLoading] = useState(true);
  const [jerseysError, setJerseysError] = useState<string | null>(null);
  const [scopedPage, setScopedPage] = useState<ScopedPage>({ scope: "", page: 0 });
  const [authEvents, setAuthEvents] = useState<AuthEvents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSheetOpen, setRoleSheetOpen] = useState(false);
  const [pendingRole, setPendingRole] = useState<"user" | "admin" | null>(null);
  const [roleUpdating, setRoleUpdating] = useState(false);
  const [grantCompOpen, setGrantCompOpen] = useState(false);
  const [grantCompExpires, setGrantCompExpires] = useState(defaultGrantCompExpiresLocal);
  const [grantCompSaving, setGrantCompSaving] = useState(false);
  const [grantCompError, setGrantCompError] = useState<string | null>(null);
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    if (!token || !userId) {
      return;
    }
    Promise.all([
      apiFetch<AdminCollectorUser>(`/admin/collectors/${userId}`, { token }),
      apiFetch<AuthEvents>(`/admin/collectors/${userId}/auth-events`, { token }),
    ])
      .then(([userBody, eventsBody]) => {
        setCollector(adminCollectorUserSchema.parse(userBody));
        setAuthEvents(authEventsSchema.parse(eventsBody));
        setError(null);
      })
      .catch((fetchError) => {
        setCollector(null);
        setAuthEvents(null);
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load collector");
      });
  }, [token, userId]);

  const pageScope = userId ?? "";
  const page = pageInScope(scopedPage, pageScope);

  useEffect(() => {
    if (!token || !userId) {
      return;
    }
    let cancelled = false;
    setJerseysLoading(true);
    apiFetch<AdminCollectorJerseyList>(`/admin/collectors/${userId}/jerseys?${pageParams(page)}`, {
      token,
    })
      .then((body) => {
        if (cancelled) {
          return;
        }
        setJerseys(adminCollectorJerseyListSchema.parse(body));
        setFocusedRowIndex(0);
        setJerseysError(null);
      })
      .catch((fetchError) => {
        if (cancelled) {
          return;
        }
        setJerseys(null);
        setJerseysError(
          fetchError instanceof Error ? fetchError.message : "Failed to load jerseys",
        );
      })
      .finally(() => {
        if (!cancelled) {
          setJerseysLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, userId, page]);

  const isSelf = currentUser?.id === userId;
  const isLastAdmin = collector?.role === "admin" && (collector?.adminCount ?? 0) <= 1;
  const demoteDisabled = isSelf || isLastAdmin;
  const demoteHelperText = isSelf
    ? "You cannot demote your own Staff access."
    : isLastAdmin
      ? "At least one Staff access account must remain."
      : null;

  function openJersey(jerseyId: string) {
    navigate(`/collectors/${userId}/jerseys/${jerseyId}`);
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    jerseyId: string,
    rowIndex: number,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openJersey(jerseyId);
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

  function requestRoleChange(nextRole: "user" | "admin") {
    setRoleError(null);
    if (isSelf && nextRole === "user") {
      setRoleError("You cannot demote your own Staff access.");
      return;
    }
    if (isLastAdmin && nextRole === "user") {
      setRoleError("At least one Staff access account must remain.");
      return;
    }
    setPendingRole(nextRole);
    setRoleSheetOpen(true);
  }

  async function confirmRoleChange() {
    if (!token || !userId || !pendingRole) {
      return;
    }
    setRoleUpdating(true);
    setRoleError(null);
    try {
      const updated = await apiFetch<AdminCollectorUser>(`/admin/collectors/${userId}/role`, {
        token,
        method: "PATCH",
        body: JSON.stringify({ role: pendingRole }),
      });
      setCollector(adminCollectorUserSchema.parse(updated));
      setRoleSheetOpen(false);
      setPendingRole(null);
    } catch (updateError) {
      setRoleError(updateError instanceof Error ? updateError.message : "Failed to update role");
    } finally {
      setRoleUpdating(false);
    }
  }

  async function saveGrantComp() {
    if (!token || !userId || !collector) {
      return;
    }
    setGrantCompSaving(true);
    setGrantCompError(null);
    try {
      const entitlement = await apiFetch<Entitlement>(
        `/admin/collectors/${userId}/entitlement/comp`,
        {
          token,
          method: "PATCH",
          body: JSON.stringify({ expires: localDatetimeToIso(grantCompExpires) }),
        },
      );
      const parsedEntitlement = grantCompResponseSchema.parse(entitlement);
      setCollector(
        adminCollectorUserSchema.parse({
          ...collector,
          entitlement: parsedEntitlement,
        }),
      );
      setGrantCompOpen(false);
    } catch (updateError) {
      setGrantCompError(
        updateError instanceof Error ? updateError.message : "Failed to grant comp",
      );
    } finally {
      setGrantCompSaving(false);
    }
  }

  async function confirmRevokeSessions() {
    if (!token || !userId) {
      return;
    }
    setRevoking(true);
    try {
      await apiFetch(`/admin/collectors/${userId}/sessions/revoke`, { token, method: "POST" });
      setRevokeOpen(false);
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Failed to revoke sessions");
    } finally {
      setRevoking(false);
    }
  }

  const roleSheetTitle = pendingRole === "admin" ? "Grant Staff access?" : "Remove Staff access?";
  const roleSheetDescription =
    pendingRole === "admin"
      ? `Grant Staff access to ${collector?.email ?? "this user"}? They can sign in to Admin SPA.`
      : `Remove Staff access from ${collector?.email ?? "this user"}? They will no longer access Admin SPA.`;

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/collectors" />
        <h2>{collector?.email ?? "Collector"}</h2>
      </div>

      {error || jerseysError ? <div className="banner-error">{error ?? jerseysError}</div> : null}
      {roleError ? <div className="banner-error">{roleError}</div> : null}

      {collector ? (
        <section className="summary-panel">
          <dl className="stats-row">
            <div>
              <dt>Role</dt>
              <dd className="type-mono">{collector.role}</dd>
            </div>
            <div>
              <dt>Jerseys</dt>
              <dd className="type-mono">{collector.jerseyCount}</dd>
            </div>
            <div>
              <dt>Joined</dt>
              <dd className="type-mono">
                {new Date(collector.createdAt).toLocaleDateString("en-GB", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </dd>
            </div>
            <div>
              <dt>Entitlement</dt>
              <dd className="type-mono">
                {formatEntitlementSource(collector.entitlement.source)}
                {collector.entitlement.source
                  ? ` · ${formatEntitlementExpires(collector.entitlement.expires)}`
                  : null}
              </dd>
            </div>
          </dl>

          <div className="toolbar toolbar--actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setGrantCompError(null);
                setGrantCompExpires(defaultGrantCompExpiresLocal());
                setGrantCompOpen(true);
              }}
            >
              Grant comp
            </button>
            <button
              type="button"
              className="btn btn-destructive"
              onClick={() => setRevokeOpen(true)}
            >
              Revoke sessions
            </button>
            {collector.role === "user" ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => requestRoleChange("admin")}
              >
                Grant Staff access
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => requestRoleChange("user")}
                disabled={demoteDisabled}
                title={demoteHelperText ?? undefined}
              >
                Remove Staff access
              </button>
            )}
            {demoteHelperText ? (
              <p className="type-caption toolbar-hint">{demoteHelperText}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="section-block">
        <h3 className="section-title">Jerseys</h3>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="data-table-mark" scope="col">
                  Thumb
                </th>
                <th scope="col">Club</th>
                <th scope="col">Season</th>
                <th scope="col">Type</th>
              </tr>
            </thead>
            <tbody>
              {!jerseys || jerseys.rows.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state data-table-empty">
                      <h2>No jerseys</h2>
                      <p>This collector has not saved any jerseys yet.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                jerseys.rows.map((row, rowIndex) => (
                  <tr
                    key={row.id}
                    tabIndex={rowIndex === focusedRowIndex ? 0 : -1}
                    onClick={() => openJersey(row.id)}
                    onFocus={() => setFocusedRowIndex(rowIndex)}
                    onKeyDown={(event) => handleRowKeyDown(event, row.id, rowIndex)}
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {page > 0 || (jerseys && jerseys.total > PAGE_SIZE) ? (
          <TablePagination
            label="jerseys"
            page={page}
            list={jerseys}
            loading={jerseysLoading}
            onPage={(next) => setScopedPage({ scope: pageScope, page: next })}
          />
        ) : null}
      </section>

      <section className="section-block">
        <h3 className="section-title">Auth events</h3>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">Provider</th>
                <th scope="col">When</th>
              </tr>
            </thead>
            <tbody>
              {!authEvents || authEvents.events.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <div className="empty-state data-table-empty">
                      <h2>No Auth events</h2>
                      <p>This collector has no login history yet.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                authEvents.events.map((row) => (
                  <tr key={row.id}>
                    <td className="data-table-primary">{formatAuthEventKind(row.kind)}</td>
                    <td className="data-table-mono">{row.provider ?? "—"}</td>
                    <td className="data-table-meta">{formatAuthDateTime(row.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmSheet
        open={roleSheetOpen}
        title={roleSheetTitle}
        description={roleSheetDescription}
        confirmLabel={pendingRole === "admin" ? "Grant access" : "Remove access"}
        onClose={() => {
          if (!roleUpdating) {
            setRoleSheetOpen(false);
            setPendingRole(null);
          }
        }}
        onConfirm={confirmRoleChange}
        confirming={roleUpdating}
      />

      <ConfirmSheet
        open={revokeOpen}
        title="Revoke this collector’s sessions?"
        description="Every Auth session for this User will stop working. They will need to sign in again."
        confirmLabel="Revoke sessions"
        confirming={revoking}
        onClose={() => {
          if (!revoking) {
            setRevokeOpen(false);
          }
        }}
        onConfirm={() => void confirmRevokeSessions()}
      />

      <GrantCompSheet
        open={grantCompOpen}
        expires={grantCompExpires}
        minExpires={toLocalDatetime(new Date())}
        onExpiresChange={setGrantCompExpires}
        onClose={() => {
          if (!grantCompSaving) {
            setGrantCompOpen(false);
            setGrantCompError(null);
          }
        }}
        onSave={saveGrantComp}
        saving={grantCompSaving}
        error={grantCompError}
      />
    </div>
  );
}

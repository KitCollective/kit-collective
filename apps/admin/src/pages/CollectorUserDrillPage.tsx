import {
  type AdminCollectorUser,
  adminCollectorJerseyListSchema,
  adminCollectorUserSchema,
  authEventsSchema,
  type Entitlement,
  grantCompResponseSchema,
} from "@kit/api-contract";
import { type KeyboardEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { BackLink } from "../components/BackLink.js";
import { GrantCompSheet } from "../components/GrantCompSheet.js";
import { useListAddress } from "../components/list-address.js";
import { Sheet } from "../components/Sheet.js";
import { SuspendCollector } from "../components/SuspendCollector.js";
import { PAGE_SIZE, pageParams, TablePagination } from "../components/TablePagination.js";
import { useToast } from "../components/Toast.js";
import { formatAuthDateTime, formatAuthEventKind } from "./auth-event-labels.js";
import { CollectorStaffActions } from "./CollectorStaffActions.js";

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
  const toast = useToast();
  const navigate = useNavigate();
  const { page, change } = useListAddress();
  const path = userId ? `/admin/collectors/${userId}` : null;
  const user = useApiResource(path, adminCollectorUserSchema, {
    failure: "Failed to load collector",
  });
  // A Staff action is a new audit record, and a revoke a new Auth event.
  const [staffActions, setStaffActions] = useState(0);
  const [revokes, setRevokes] = useState(0);
  const events = useApiResource(path && `${path}/auth-events`, authEventsSchema, {
    failure: "Failed to load Auth events",
    revision: revokes,
  });
  const jerseyList = useApiResource(
    path && `${path}/jerseys?${pageParams(page)}`,
    adminCollectorJerseyListSchema,
    { failure: "Failed to load jerseys" },
  );
  const collector = user.data;
  const authEvents = events.data;
  const jerseys = jerseyList.data;
  const error = user.error ?? jerseyList.error ?? events.error;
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
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (jerseys) {
      setFocusedRowIndex(0);
    }
  }, [jerseys]);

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
      user.replace(adminCollectorUserSchema.parse(updated));
      setStaffActions((count) => count + 1);
      setRoleSheetOpen(false);
      setPendingRole(null);
      toast.show({
        message: pendingRole === "admin" ? "Staff access granted." : "Staff access removed.",
        audit: { action: "staff_access.changed", targetType: "user", targetId: userId },
      });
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
      user.replace(
        adminCollectorUserSchema.parse({
          ...collector,
          entitlement: parsedEntitlement,
        }),
      );
      setStaffActions((count) => count + 1);
      setGrantCompOpen(false);
      toast.show({
        message: "Comp granted.",
        audit: { action: "entitlement.comp_granted", targetType: "user", targetId: userId },
      });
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
      setStaffActions((count) => count + 1);
      setRevokes((count) => count + 1);
      setRevokeOpen(false);
      toast.show({
        message: "Sessions revoked.",
        audit: { action: "sessions.revoked", targetType: "user", targetId: userId },
      });
    } catch (revokeError) {
      setRoleError(
        revokeError instanceof Error ? revokeError.message : "Failed to revoke sessions",
      );
    } finally {
      setRevoking(false);
    }
  }

  /**
   * Reads the export with the bearer and hands it over as a file, so no token ever sits in a URL.
   * Each export is recorded, so Staff actions are read again.
   */
  async function exportCollector() {
    if (!token || !userId) {
      return;
    }
    setExporting(true);
    setRoleError(null);
    try {
      const body = await apiFetch(`/admin/collectors/${userId}/export`, { token });
      const file = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
      const address = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = address;
      link.download = `kitcollective-export-${userId}.json`;
      link.click();
      URL.revokeObjectURL(address);
      toast.show({
        message: "Data exported.",
        audit: { action: "user.exported", targetType: "user", targetId: userId },
      });
    } catch (failure) {
      setRoleError(failure instanceof Error ? failure.message : "Failed to export the data");
    } finally {
      setStaffActions((count) => count + 1);
      setExporting(false);
    }
  }

  async function confirmDeleteCollector() {
    if (!token || !userId) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch(`/admin/collectors/${userId}`, {
        token,
        method: "DELETE",
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      setDeleteOpen(false);
      navigate("/collectors");
      toast.show({
        message: "Account deleted.",
        audit: { action: "user.deleted", targetType: "user", targetId: userId },
      });
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : "Failed to delete the account");
    } finally {
      setDeleting(false);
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

      {error ? <div className="banner-error">{error}</div> : null}
      {roleError ? <div className="banner-error">{roleError}</div> : null}

      {user.loading ? <p className="type-body">Loading collector…</p> : null}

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
            <button
              type="button"
              className="btn btn-secondary"
              disabled={exporting}
              aria-busy={exporting}
              onClick={() => void exportCollector()}
            >
              <span className="btn-label">Export data</span>
              {exporting ? <span className="btn-spinner" aria-hidden="true" /> : null}
            </button>
            <button
              type="button"
              className="btn btn-destructive"
              onClick={() => {
                setDeleteReason("");
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              Delete account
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

          {userId ? (
            <SuspendCollector
              userId={userId}
              suspended={collector.suspended}
              onChanged={(changed) => {
                user.replace(changed);
                // A suspend is a Staff action, and it ends every session.
                setStaffActions((count) => count + 1);
                setRevokes((count) => count + 1);
              }}
            />
          ) : null}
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
              {!jerseys ? (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state data-table-empty">
                      {jerseyList.loading ? "Loading jerseys…" : "Could not be loaded."}
                    </div>
                  </td>
                </tr>
              ) : jerseys.rows.length === 0 ? (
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
            loading={jerseyList.loading}
            onPage={(next) => change({ page: next })}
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
              {!authEvents ? (
                <tr>
                  <td colSpan={3}>
                    <div className="empty-state data-table-empty">
                      {events.loading ? "Loading Auth events…" : "Could not be loaded."}
                    </div>
                  </td>
                </tr>
              ) : authEvents.events.length === 0 ? (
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

      {userId ? (
        <CollectorStaffActions key={userId} userId={userId} revision={staffActions} />
      ) : null}

      <Sheet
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

      <Sheet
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

      <Sheet
        open={deleteOpen}
        title="Delete this account?"
        description={`This deletes ${collector?.email ?? "this collector"}, their jerseys, wishes and Conversations, as when they delete their account in the app. It cannot be undone. They get the account-deleted mail, and the reason is kept in the audit log.`}
        confirmLabel="Delete account"
        confirming={deleting}
        confirmDisabled={deleteReason.trim().length === 0}
        onClose={() => {
          if (!deleting) {
            setDeleteOpen(false);
          }
        }}
        onConfirm={() => void confirmDeleteCollector()}
      >
        {deleteError ? <div className="banner-error">{deleteError}</div> : null}
        <div className="field">
          <label htmlFor="delete-collector-reason">Reason</label>
          <textarea
            id="delete-collector-reason"
            value={deleteReason}
            maxLength={500}
            rows={3}
            required
            disabled={deleting}
            onChange={(event) => setDeleteReason(event.target.value)}
          />
        </div>
      </Sheet>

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

import {
  type AdminCollectorUser,
  adminCollectorUserSchema,
  authEventsSchema,
  type Entitlement,
  grantCompResponseSchema,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { GrantCompSheet } from "../components/GrantCompSheet.js";
import { Menu } from "../components/Menu.js";
import { RecordPage } from "../components/RecordPage.js";
import { Sheet } from "../components/Sheet.js";
import { SuspendCollector } from "../components/SuspendCollector.js";
import { useToast } from "../components/Toast.js";
import { formatAuthDateTime, formatAuthEventKind } from "./auth-event-labels.js";
import { CollectorStaffActions } from "./CollectorStaffActions.js";
import { PLAN_LABELS } from "./CollectorsTable.js";
import { UserJerseysTable } from "./UserJerseysTable.js";

/** "Comp until 2027-01-05", "Apple", or "No plan". */
function planText(entitlement: Entitlement): string {
  if (!entitlement.live || !entitlement.source) {
    return PLAN_LABELS.none;
  }
  const plan = PLAN_LABELS[entitlement.source];
  return entitlement.expires ? `${plan} until ${entitlement.expires.slice(0, 10)}` : plan;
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

/**
 * A Collector's record page (ticket 46; docs/design-system.md, Revision 2026-12-04): avatar,
 * handle, e-mail and state in the header with the actions on the right, reversible first; their
 * UserJerseys, the Staff actions on them and their Auth events in the main column; details and
 * data requests in the rail.
 */
export function CollectorUserDrillPage() {
  const { userId } = useParams();
  const { token, user: currentUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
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
  const collector = user.data;
  const authEvents = events.data;
  const error = user.error ?? events.error;
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSheetOpen, setRoleSheetOpen] = useState(false);
  const [pendingRole, setPendingRole] = useState<"user" | "admin" | null>(null);
  const [roleUpdating, setRoleUpdating] = useState(false);
  const [grantCompOpen, setGrantCompOpen] = useState(false);
  const [grantCompExpires, setGrantCompExpires] = useState(defaultGrantCompExpiresLocal);
  const [grantCompSaving, setGrantCompSaving] = useState(false);
  const [grantCompError, setGrantCompError] = useState<string | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isSelf = currentUser?.id === userId;
  const isLastAdmin = collector?.role === "admin" && (collector?.adminCount ?? 0) <= 1;
  const demoteHelperText = isSelf
    ? "You cannot demote your own Staff access."
    : isLastAdmin
      ? "At least one Staff access account must remain."
      : undefined;

  function requestRoleChange(nextRole: "user" | "admin") {
    setRoleError(null);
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
    <RecordPage
      back="/collectors"
      noun="Collector"
      title={collector ? `@${collector.handle}` : null}
      mark={
        collector ? (
          <span
            className={
              collector.role === "admin"
                ? "avatar-initials avatar-initials--record avatar-initials--staff"
                : "avatar-initials avatar-initials--record"
            }
            aria-hidden="true"
          >
            {collector.handle.slice(0, 2).toUpperCase() || collector.monogram}
          </span>
        ) : null
      }
      subtitle={collector?.email}
      state={
        collector ? (
          <>
            {collector.suspended ? (
              <span className="status-pill status-pill--danger">Suspended</span>
            ) : collector.role === "admin" ? (
              <span className="status-pill">Staff</span>
            ) : (
              <span className="status-pill">Active</span>
            )}
            {collector.entitlement.live && collector.entitlement.source ? (
              <span className="status-pill">{PLAN_LABELS[collector.entitlement.source]}</span>
            ) : null}
          </>
        ) : null
      }
      actions={
        collector && userId ? (
          <>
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
            <SuspendCollector
              userId={userId}
              suspended={collector.suspended}
              inHeader
              onChanged={(changed) => {
                user.replace(changed);
                // A suspend is a Staff action, and it ends every session.
                setStaffActions((count) => count + 1);
                setRevokes((count) => count + 1);
              }}
            />
            <Menu
              label="More actions"
              items={[
                collector.role === "user"
                  ? { label: "Grant Staff access", onSelect: () => requestRoleChange("admin") }
                  : {
                      label: "Remove Staff access",
                      disabledReason: demoteHelperText,
                      onSelect: () => requestRoleChange("user"),
                    },
                {
                  label: "Revoke sessions",
                  destructive: true,
                  onSelect: () => setRevokeOpen(true),
                },
              ]}
            />
          </>
        ) : null
      }
      details={
        collector
          ? [
              { label: "Plan", value: planText(collector.entitlement) },
              {
                label: "Jerseys",
                value: <span className="type-mono">{collector.jerseyCount}</span>,
              },
              {
                label: "Joined",
                value: <span className="type-mono">{collector.createdAt.slice(0, 10)}</span>,
              },
              { label: "Role", value: collector.role === "admin" ? "Staff" : "Collector" },
              ...(collector.suspended
                ? [
                    {
                      label: "Suspended",
                      value: `By ${collector.suspended.by.email ?? "Deleted Staff"}, ${formatAuthDateTime(collector.suspended.at)}: ${collector.suspended.reason}`,
                    },
                  ]
                : []),
            ]
          : undefined
      }
      rail={
        <section className="record-rail-section" aria-labelledby="data-requests">
          <h3 id="data-requests" className="record-section-title">
            Data requests
          </h3>
          <div className="record-rail-actions">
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
              className="btn btn-danger-text"
              onClick={() => {
                setDeleteReason("");
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              Delete account
            </button>
          </div>
        </section>
      }
      error={error ?? roleError}
      loading={user.loading}
    >
      {collector && userId ? (
        <>
          <section className="record-section">
            <h3 className="record-section-title">Jerseys</h3>
            <UserJerseysTable owner={userId} />
          </section>

          <CollectorStaffActions key={userId} userId={userId} revision={staffActions} />

          <section className="record-section">
            <h3 className="record-section-title">Auth events</h3>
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
        </>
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
    </RecordPage>
  );
}

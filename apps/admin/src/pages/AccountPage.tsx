import { authEventsSchema } from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { Sheet } from "../components/Sheet.js";
import { formatAuthDateTime, formatAuthEventKind } from "./auth-event-labels.js";

export function AccountPage() {
  const { token, user, logout } = useAuth();
  const events = useApiResource("/identity/auth-events", authEventsSchema, {
    failure: "Failed to load Auth events",
  });
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);

  async function confirmRevoke() {
    if (!token) {
      return;
    }
    setRevoking(true);
    try {
      await apiFetch("/identity/sessions/revoke-all", { token, method: "POST" });
      setRevokeOpen(false);
      logout();
    } catch (failure) {
      setRevokeError(failure instanceof Error ? failure.message : "Failed to revoke sessions");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="drill-page">
      <header className="record-header">
        <div className="record-header-identity">
          <h2>Account</h2>
          {user ? (
            <div className="identity-cell">
              <span className="avatar-initials avatar-initials--staff" aria-hidden="true">
                {user.handle.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <div className="data-table-primary">{user.handle}</div>
                <div className="data-table-meta">{user.email}</div>
              </div>
              <span className="status-pill">Staff</span>
            </div>
          ) : null}
        </div>
        <div className="record-header-actions">
          <button type="button" className="btn btn-danger-text" onClick={() => setRevokeOpen(true)}>
            Revoke sessions
          </button>
        </div>
      </header>

      {(revokeError ?? events.error) ? (
        <div className="banner-error">{revokeError ?? events.error}</div>
      ) : null}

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
              {!events.data ? (
                <tr>
                  <td colSpan={3}>
                    <div className="empty-state data-table-empty">
                      {events.loading ? "Loading Auth events…" : "Could not be loaded."}
                    </div>
                  </td>
                </tr>
              ) : events.data.events.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <div className="empty-state data-table-empty">
                      <h2>No Auth events yet</h2>
                      <p>Your login, logout, failure, reset, and provider link will appear here.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                events.data.events.map((row) => (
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

      <Sheet
        open={revokeOpen}
        title="Revoke all sessions?"
        description="You will be signed out on every browser and device, including this one."
        confirmLabel="Revoke sessions"
        confirming={revoking}
        onClose={() => {
          if (!revoking) {
            setRevokeOpen(false);
          }
        }}
        onConfirm={() => void confirmRevoke()}
      />
    </div>
  );
}

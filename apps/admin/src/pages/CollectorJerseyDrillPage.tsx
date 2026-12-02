import { adminCollectorJerseyDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { BackLink } from "../components/BackLink.js";
import { ConfirmSheet } from "../components/ConfirmSheet.js";

export function CollectorJerseyDrillPage() {
  const { userId, jerseyId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const {
    data: jersey,
    error,
    loading,
  } = useApiResource(
    userId && jerseyId ? `/admin/collectors/${userId}/jerseys/${jerseyId}` : null,
    adminCollectorJerseyDrillSchema,
    { failure: "Failed to load jersey" },
  );
  const [takeDownError, setTakeDownError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [takingDown, setTakingDown] = useState(false);
  const [reason, setReason] = useState("");

  async function confirmTakeDown() {
    if (!token || !userId || !jerseyId) {
      return;
    }
    setTakingDown(true);
    setTakeDownError(null);
    try {
      await apiFetch<void>(`/admin/collectors/${userId}/jerseys/${jerseyId}`, {
        token,
        method: "DELETE",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      navigate(`/collectors/${userId}`);
    } catch (takeDownFailure) {
      setTakeDownError(
        takeDownFailure instanceof Error
          ? takeDownFailure.message
          : "Take-down failed. The jersey was not removed.",
      );
    } finally {
      setTakingDown(false);
    }
  }

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to={`/collectors/${userId}`} />
        <h2>{jersey ? `${jersey.clubLabel || "—"} · ${jersey.seasonLabel}` : "Jersey"}</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading jersey…</p> : null}

      {jersey ? (
        <>
          <div className="jersey-photo-grid">
            {jersey.photos.map((photo) =>
              token ? (
                <AuthenticatedImage
                  key={photo.id}
                  path={photo.photoPath}
                  token={token}
                  className="drill-photo"
                  alt={`${photo.role} photo`}
                />
              ) : null,
            )}
          </div>

          <section className="summary-panel">
            <dl className="stats-row">
              <div>
                <dt>Type</dt>
                <dd className="type-mono">{jersey.type}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd className="type-mono">{jersey.size}</dd>
              </div>
              <div>
                <dt>Condition</dt>
                <dd className="type-mono">{jersey.condition} / 10</dd>
              </div>
            </dl>

            <div className="toolbar toolbar--actions">
              <button
                type="button"
                className="btn btn-destructive"
                onClick={() => {
                  setReason("");
                  setTakeDownError(null);
                  setConfirmOpen(true);
                }}
              >
                Take down
              </button>
            </div>
          </section>
        </>
      ) : null}

      <ConfirmSheet
        open={confirmOpen}
        title="Take down this jersey?"
        description="This permanently deletes the collector's copy and photos. Kit stamdata is not affected. The reason is mailed to the owner and kept in the audit log."
        confirmLabel="Take down"
        onClose={() => {
          if (!takingDown) {
            setConfirmOpen(false);
          }
        }}
        onConfirm={confirmTakeDown}
        confirming={takingDown}
        confirmDisabled={reason.trim().length === 0}
      >
        {takeDownError ? <div className="banner-error">{takeDownError}</div> : null}
        <div className="field">
          <label htmlFor="take-down-reason">Reason</label>
          <textarea
            id="take-down-reason"
            value={reason}
            maxLength={500}
            rows={3}
            required
            disabled={takingDown}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      </ConfirmSheet>
    </div>
  );
}

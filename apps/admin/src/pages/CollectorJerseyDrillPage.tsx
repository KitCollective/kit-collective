import { adminCollectorJerseyDrillSchema } from "@kit/api-contract";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { BackLink } from "../components/BackLink.js";
import { QUICK_REASONS } from "../components/quick-reasons.js";
import { ReasonField } from "../components/ReasonField.js";
import { Sheet } from "../components/Sheet.js";
import { useToast } from "../components/Toast.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

export function CollectorJerseyDrillPage() {
  const { userId, jerseyId } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const {
    data: jersey,
    error,
    loading,
    replace: showJersey,
  } = useApiResource(
    userId && jerseyId ? `/admin/collectors/${userId}/jerseys/${jerseyId}` : null,
    adminCollectorJerseyDrillSchema,
    { failure: "Failed to load jersey" },
  );
  const [takeDownError, setTakeDownError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [takingDown, setTakingDown] = useState(false);
  const [reason, setReason] = useState("");
  const [hideAction, setHideAction] = useState<"hide" | "restore" | null>(null);
  const [hideReason, setHideReason] = useState("");
  const [hiding, setHiding] = useState(false);
  const [hideError, setHideError] = useState<string | null>(null);

  function startHide(action: "hide" | "restore") {
    setHideAction(action);
    setHideReason("");
    setHideError(null);
  }

  /** Hides the jersey from other Collectors, or restores it; the answer is the drill again. */
  async function confirmHide() {
    if (!token || !userId || !jerseyId || !hideAction) {
      return;
    }
    setHiding(true);
    setHideError(null);
    try {
      const body = await apiFetch(`/admin/collectors/${userId}/jerseys/${jerseyId}/${hideAction}`, {
        token,
        method: "POST",
        body: JSON.stringify({ reason: hideReason.trim() }),
      });
      showJersey(adminCollectorJerseyDrillSchema.parse(body));
      setHideAction(null);
      toast.show({
        message: hideAction === "restore" ? "Jersey restored." : "Jersey hidden.",
        audit: {
          action: hideAction === "restore" ? "user_jersey.restored" : "user_jersey.hidden",
          targetType: "user_jersey",
          targetId: jerseyId,
        },
      });
    } catch (failure) {
      setHideError(failure instanceof Error ? failure.message : "Failed to change the jersey");
    } finally {
      setHiding(false);
    }
  }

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
      toast.show({
        message: "Jersey taken down.",
        // The take-down record names the owner, since the jersey is gone.
        audit: { action: "user_jersey.taken_down", targetType: "user", targetId: userId },
      });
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

            {jersey.hiddenByStaff ? (
              <p className="type-body">
                {`Hidden by Staff: ${jersey.hiddenByStaff.by.email ?? "Deleted Staff"}, ${formatAuthDateTime(jersey.hiddenByStaff.at)}. Other collectors do not see it.`}
              </p>
            ) : null}

            <div className="toolbar toolbar--actions">
              {jersey.hiddenByStaff ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => startHide("restore")}
                >
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => startHide("hide")}
                >
                  Hide
                </button>
              )}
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

      <Sheet
        open={hideAction !== null}
        title={hideAction === "restore" ? "Restore this jersey?" : "Hide this jersey?"}
        description={
          hideAction === "restore"
            ? "Other collectors see it again wherever they would see it before. The reason is kept in the audit log."
            : "Other collectors no longer see it, as if it were Private; the owner still does. Nothing is deleted, and the owner's own setting does not change. The reason is kept in the audit log."
        }
        confirmLabel={hideAction === "restore" ? "Restore" : "Hide"}
        confirmTone="primary"
        confirming={hiding}
        confirmDisabled={hideReason.trim().length === 0}
        onClose={() => {
          if (!hiding) {
            setHideAction(null);
          }
        }}
        onConfirm={() => void confirmHide()}
      >
        {hideError ? <div className="banner-error">{hideError}</div> : null}
        <ReasonField
          id="hide-jersey-reason"
          label="Reason"
          value={hideReason}
          disabled={hiding}
          reasons={hideAction === "restore" ? [] : QUICK_REASONS.hide}
          onChange={setHideReason}
        />
      </Sheet>

      <Sheet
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
        <ReasonField
          id="take-down-reason"
          label="Reason"
          value={reason}
          disabled={takingDown}
          onChange={setReason}
        />
      </Sheet>
    </div>
  );
}

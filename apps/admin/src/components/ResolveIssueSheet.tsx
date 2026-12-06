import type { AdminIngestIssueRow } from "@kit/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { Sheet } from "./Sheet.js";
import { useToast } from "./Toast.js";
import { type FoundOrganization, useOrganizationSearch } from "./use-organization-search.js";

/**
 * Resolve an ingest issue with a written resolution (ticket 37). For an unmapped team, Staff can
 * also pick the club or national team it means; the next run maps it by itself.
 */
export function ResolveIssueSheet({
  issue,
  onCancel,
  onResolved,
}: {
  issue: AdminIngestIssueRow | null;
  onCancel: () => void;
  onResolved: () => void;
}) {
  const { token } = useAuth();
  const toast = useToast();
  const [resolution, setResolution] = useState("");
  const [search, setSearch] = useState("");
  const [club, setClub] = useState<FoundOrganization | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = useOrganizationSearch(issue?.team ? search : "");

  // A new issue starts empty.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the issue is the trigger, not a value read.
  useEffect(() => {
    setResolution("");
    setSearch("");
    setClub(null);
    setError(null);
  }, [issue?.id]);

  async function confirm() {
    if (!token || !issue) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/admin/ingest/issues/${issue.id}/resolve`, {
        token,
        method: "POST",
        body: JSON.stringify({
          resolution: resolution.trim(),
          ...(club ? { organizationId: club.id } : {}),
        }),
      });
      onResolved();
      toast.show({
        message: club ? `Issue resolved; mapped to ${club.name}.` : "Issue resolved.",
        audit: { action: "ingest_issue.resolved", targetType: "ingest_issue", targetId: issue.id },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The issue could not be resolved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={issue !== null}
      title="Resolve this issue?"
      description="It leaves the open list. The resolution is kept on the issue and in the audit log."
      confirmLabel="Resolve"
      confirmTone="primary"
      confirming={saving}
      confirmDisabled={resolution.trim().length === 0}
      onClose={() => {
        if (!saving) {
          onCancel();
        }
      }}
      onConfirm={() => void confirm()}
    >
      {error ? <div className="banner-error">{error}</div> : null}
      {issue ? <p className="type-body">{`${issue.reason}: ${issue.message}`}</p> : null}
      {issue?.team ? (
        <div className="field">
          <label htmlFor="resolve-club-search">
            {`Map ${issue.team.name ?? `FKA team ${issue.team.fkaTeamId}`} to a club (optional)`}
          </label>
          {club ? (
            <button
              type="button"
              className="chip"
              aria-label={`Remove ${club.name}`}
              onClick={() => setClub(null)}
            >
              {club.name}
            </button>
          ) : (
            <>
              <input
                id="resolve-club-search"
                type="search"
                value={search}
                disabled={saving}
                placeholder="Search by name"
                onChange={(event) => setSearch(event.target.value)}
              />
              {found.length > 0 ? (
                <ul className="pick-list" aria-label="Matches">
                  {found.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="btn btn-tertiary"
                        onClick={() => setClub(item)}
                      >
                        {`Map to ${item.name}`}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="resolve-resolution">Resolution</label>
        <textarea
          id="resolve-resolution"
          value={resolution}
          maxLength={500}
          rows={3}
          required
          disabled={saving}
          onChange={(event) => setResolution(event.target.value)}
        />
      </div>
    </Sheet>
  );
}

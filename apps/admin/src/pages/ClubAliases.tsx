import {
  type AdminCatalogAlias,
  type AdminCatalogAliasList,
  adminCatalogAliasListSchema,
} from "@kit/api-contract";
import { useState } from "react";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ReasonField } from "../components/ReasonField.js";
import { Sheet } from "../components/Sheet.js";
import { useToast } from "../components/Toast.js";

function source(alias: AdminCatalogAlias): string {
  if (alias.appliedBy) {
    const who = alias.appliedBy.handle
      ? `@${alias.appliedBy.handle}`
      : (alias.appliedBy.email ?? "Deleted Staff");
    return `Applied by ${who}, ${alias.appliedBy.at.slice(0, 10)}`;
  }
  return alias.source === "seed" ? "Seeded" : "Added in Admin";
}

/**
 * A team's aliases on its page (ticket 48): an alias an applied Vision proposal added names who
 * applied it, and can be removed with a reason. A seeded alias comes back with the next seed run,
 * so it has no Remove.
 */
export function ClubAliases({ clubId }: { clubId: string }) {
  const { token } = useAuth();
  const toast = useToast();
  const loaded = useApiResource(
    `/admin/catalog/clubs/${clubId}/aliases`,
    adminCatalogAliasListSchema,
    {
      failure: "Failed to load the aliases",
    },
  );
  // The list the last removal answered; until then, the one loaded.
  const [answered, setAnswered] = useState<AdminCatalogAliasList | null>(null);
  const list = answered ?? loaded.data;
  const [removing, setRemoving] = useState<AdminCatalogAlias | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function remove() {
    if (!token || !removing) {
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const body = await apiFetch(`/admin/catalog/clubs/${clubId}/aliases/${removing.id}/remove`, {
        token,
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setAnswered(adminCatalogAliasListSchema.parse(body));
      setRemoving(null);
      toast.show({
        message: "Alias removed.",
        audit: { action: "catalog_alias.removed", targetType: "club", targetId: clubId },
      });
    } catch (refused) {
      setFailure(refused instanceof Error ? refused.message : "Failed to remove the alias");
    } finally {
      setBusy(false);
    }
  }

  const rows = list?.rows ?? [];
  return (
    <section className="record-section club-aliases" aria-labelledby="club-aliases-title">
      <h3 id="club-aliases-title" className="record-section-title">
        Aliases
      </h3>
      {loaded.error ? <p className="data-table-message">{loaded.error}</p> : null}
      {list && rows.length === 0 ? (
        <p className="type-body-dense">No aliases. An applied Vision proposal adds one here.</p>
      ) : null}
      {rows.length > 0 ? (
        <ul className="record-list">
          {rows.map((alias) => (
            <li key={alias.id} className="club-alias">
              <span className="data-table-primary">{alias.text}</span>
              <span className="type-mono">{alias.locale}</span>
              <span className="data-table-meta">{source(alias)}</span>
              {alias.source === "admin" ? (
                <button
                  type="button"
                  className="btn btn-danger-text"
                  aria-label={`Remove ${alias.text}`}
                  onClick={() => {
                    setReason("");
                    setFailure(null);
                    setRemoving(alias);
                  }}
                >
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <Sheet
        open={removing !== null}
        title="Remove this alias?"
        description={`Vision no longer reads “${removing?.text ?? ""}” as this team. It is kept in the audit log.`}
        confirmLabel="Remove alias"
        confirmTone="destructive"
        confirming={busy}
        confirmDisabled={reason.trim().length === 0}
        onClose={() => {
          if (!busy) {
            setRemoving(null);
          }
        }}
        onConfirm={() => void remove()}
      >
        {failure ? <div className="banner-error">{failure}</div> : null}
        <ReasonField
          id="alias-reason"
          label="Reason"
          value={reason}
          disabled={busy}
          onChange={setReason}
        />
      </Sheet>
    </section>
  );
}

import {
  type AdminIngestMappingRow,
  type AdminIngestMappingSaveResult,
  adminIngestMappingSaveResultSchema,
  adminIngestMappingTargetListSchema,
} from "@kit/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ConfirmSheet } from "./ConfirmSheet.js";

type Target = { type: "map"; id: string; name: string } | { type: "dropped" };

/** Competitions or manufacturers whose name contains `search`, once it has two letters. */
function useMappingTargets(kind: AdminIngestMappingRow["kind"] | null, search: string) {
  const { token } = useAuth();
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    const q = search.trim();
    if (!token || !kind || q.length < 2) {
      setFound([]);
      return;
    }
    let active = true;
    // Waits until typing stops.
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ kind, q });
      apiFetch(`/admin/ingest/mapping-targets?${query}`, { token })
        .then((body) => {
          if (active) {
            setFound(adminIngestMappingTargetListSchema.parse(body).rows);
          }
        })
        .catch(() => {
          if (active) {
            setFound([]);
          }
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [kind, search, token]);

  return found;
}

/**
 * Map a source value to a competition or manufacturer, or mark it dropped (ticket 40). The issues
 * waiting on it are resolved and their pages parsed again from the stored copy.
 */
export function MapValueSheet({
  value,
  onCancel,
  onSaved,
}: {
  value: AdminIngestMappingRow | null;
  onCancel: () => void;
  onSaved: (result: AdminIngestMappingSaveResult) => void;
}) {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<Target | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = useMappingTargets(value?.kind ?? null, search);
  const noun = value?.kind === "manufacturer" ? "manufacturer" : "competition";

  // A new value starts empty.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the value is the trigger, not a value read.
  useEffect(() => {
    setSearch("");
    setTarget(null);
    setError(null);
  }, [value?.kind, value?.key]);

  async function confirm() {
    if (!token || !value || !target) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = await apiFetch("/admin/ingest/mappings", {
        token,
        method: "PUT",
        body: JSON.stringify({
          kind: value.kind,
          key: value.key,
          target: target.type === "map" ? { type: "map", id: target.id } : { type: "dropped" },
        }),
      });
      onSaved(adminIngestMappingSaveResultSchema.parse(body));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The mapping could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ConfirmSheet
      open={value !== null}
      title={`Map ${value?.name ?? value?.key ?? "this value"}?`}
      description={`Its waiting issues are resolved and their pages parsed again, with no credits. The mapping is kept in the audit log.`}
      confirmLabel="Save mapping"
      confirmTone="primary"
      confirming={saving}
      confirmDisabled={target === null}
      onClose={() => {
        if (!saving) {
          onCancel();
        }
      }}
      onConfirm={() => void confirm()}
    >
      {error ? <div className="banner-error">{error}</div> : null}
      <div className="field">
        <label htmlFor="map-value-search">{`The ${noun} it means`}</label>
        {target ? (
          <button
            type="button"
            className="chip"
            aria-label={`Remove ${target.type === "map" ? target.name : "Dropped"}`}
            onClick={() => setTarget(null)}
          >
            {target.type === "map" ? target.name : "Dropped"}
          </button>
        ) : (
          <>
            <input
              id="map-value-search"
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
                      onClick={() => setTarget({ type: "map", ...item })}
                    >
                      {`Map to ${item.name}`}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <button
              type="button"
              className="btn btn-tertiary"
              onClick={() => setTarget({ type: "dropped" })}
            >
              {`Drop it: it is not a ${noun} we keep`}
            </button>
          </>
        )}
      </div>
    </ConfirmSheet>
  );
}

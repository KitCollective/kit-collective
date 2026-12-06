import {
  type AdminOffer,
  type AdminOfferLastChange,
  adminOfferSchema,
  type Offer,
  offerSchema,
} from "@kit/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ReasonField } from "../components/ReasonField.js";
import { Sheet } from "../components/Sheet.js";
import { Switch } from "../components/Switch.js";
import { useToast } from "../components/Toast.js";

const FIELD_LABELS = {
  monthProductId: "Month IAP product id",
  yearProductId: "Year IAP product id",
  trialEnabled: "Trial on",
  trialDays: "Trial days",
} satisfies Record<keyof Offer, string>;

const FIELDS = ["monthProductId", "yearProductId", "trialEnabled", "trialDays"] as const;

/** The Offer's rows: the two store products and the trial, each with the fields it changes. */
const ROWS = {
  month: { label: "Month product", noun: "month product", fields: ["monthProductId"] },
  year: { label: "Year product", noun: "year product", fields: ["yearProductId"] },
  trial: { label: "Trial", noun: "trial", fields: ["trialEnabled", "trialDays"] },
} satisfies Record<string, { label: string; noun: string; fields: readonly (keyof Offer)[] }>;

type RowKey = keyof typeof ROWS;

const ROW_KEYS = ["month", "year", "trial"] as const satisfies readonly RowKey[];

const STORE_NOTIFICATIONS = {
  not_connected: "Not connected",
} satisfies Record<AdminOffer["storeNotifications"], string>;

function shown(value: Offer[keyof Offer]): string {
  if (typeof value === "boolean") {
    return value ? "On" : "Off";
  }
  return String(value);
}

function rowValue(row: RowKey, offer: Offer): string {
  if (row === "month") {
    return offer.monthProductId;
  }
  if (row === "year") {
    return offer.yearProductId;
  }
  return offer.trialEnabled ? `${offer.trialDays} days` : "Off";
}

/** The newest change among a row's fields. */
function lastChange(row: RowKey, place: AdminOffer): AdminOfferLastChange | null {
  let newest: AdminOfferLastChange | null = null;
  for (const field of ROWS[row].fields) {
    const change = place.lastChanges[field];
    if (change && (!newest || change.at > newest.at)) {
      newest = change;
    }
  }
  return newest;
}

function collectorsSentence(count: number): string {
  return count === 1
    ? "1 Collector is on the Offer now."
    : `${count} Collectors are on the Offer now.`;
}

export function OfferDrillPage() {
  const { token } = useAuth();
  const toast = useToast();
  const [place, setPlace] = useState<AdminOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RowKey | null>(null);
  const [draft, setDraft] = useState<Offer | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    apiFetch<AdminOffer>("/admin/billing/offer/overview", { token })
      .then((body) => {
        const loaded = adminOfferSchema.parse(body);
        if (!cancelled) {
          setPlace(loaded);
          setError(null);
        }
      })
      .catch((fetchError) => {
        if (!cancelled) {
          setError(fetchError instanceof Error ? fetchError.message : "Failed to load offer");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const changed =
    place && draft ? FIELDS.filter((field) => place.offer[field] !== draft[field]) : [];
  const ready =
    changed.length > 0 && reason.trim().length > 0 && offerSchema.safeParse(draft).success;

  function startChange(row: RowKey) {
    if (!place) {
      return;
    }
    setDraft(place.offer);
    setReason("");
    setSaveError(null);
    setEditing(row);
  }

  function edit(change: Partial<Offer>) {
    setDraft((current) => (current ? { ...current, ...change } : current));
  }

  async function saveChange() {
    if (!token || !draft) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const answered = await apiFetch<AdminOffer>("/admin/billing/offer", {
        token,
        method: "PATCH",
        body: JSON.stringify({ ...draft, reason: reason.trim() }),
      });
      setPlace(adminOfferSchema.parse(answered));
      setEditing(null);
      toast.show({
        message: "Offer saved.",
        audit: { action: "offer.changed", targetType: "offer" },
      });
    } catch (submitError) {
      // The Sheet stays open with the answer above the change (ticket 42).
      setSaveError(submitError instanceof Error ? submitError.message : "Failed to save offer");
    } finally {
      setSaving(false);
    }
  }

  const row = editing ? ROWS[editing] : null;

  return (
    <div className="drill-page">
      <div className="drill-header">
        <h2>Offer</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      {loading ? (
        <p className="type-body">Loading offer…</p>
      ) : place ? (
        <div className="offer-place">
          <section className="offer-main" aria-labelledby="offer-rows-title">
            <h3 className="section-title" id="offer-rows-title">
              Store products and trial
            </h3>
            <table className="offer-rows">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Setting</span>
                  </th>
                  <th scope="col">Value</th>
                  <th scope="col">Last changed</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROW_KEYS.map((key) => {
                  const change = lastChange(key, place);
                  return (
                    <tr key={key}>
                      <th scope="row">{ROWS[key].label}</th>
                      <td className="type-mono">{rowValue(key, place.offer)}</td>
                      <td>
                        {change ? (
                          <>
                            <span className="offer-changed-by">
                              {change.by.email ?? "Deleted Staff"}
                            </span>
                            <span className="type-mono offer-changed-at">
                              {change.at.slice(0, 10)}
                            </span>
                          </>
                        ) : (
                          <span className="offer-changed-none">No change recorded</span>
                        )}
                      </td>
                      <td className="offer-row-action">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          aria-label={`Change ${ROWS[key].label}`}
                          onClick={() => startChange(key)}
                        >
                          Change
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <aside className="offer-rail" aria-label="What the Offer touches">
            <dl>
              <div>
                <dt>Collectors on the Offer</dt>
                <dd className="type-mono">{place.collectorsOnOffer}</dd>
              </div>
              <div>
                <dt>Store notifications</dt>
                <dd>
                  <span className="status-pill">
                    {STORE_NOTIFICATIONS[place.storeNotifications]}
                  </span>
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : null}

      <Sheet
        open={row !== null && place !== null && draft !== null}
        title={row ? `Change the ${row.noun}?` : ""}
        description={`The new value is live as soon as you save. ${collectorsSentence(place?.collectorsOnOffer ?? 0)}`}
        confirmLabel={row ? `Change ${row.noun}` : ""}
        confirmTone="primary"
        confirming={saving}
        confirmDisabled={!ready}
        onClose={() => {
          if (!saving) {
            setEditing(null);
          }
        }}
        onConfirm={saveChange}
        changes={
          place && draft
            ? changed.map((field) => ({
                label: FIELD_LABELS[field],
                now: shown(place.offer[field]),
                after: shown(draft[field]),
              }))
            : []
        }
      >
        {saveError ? (
          <div className="banner-error" role="alert">
            {saveError}
          </div>
        ) : null}
        {draft && editing === "month" ? (
          <div className="field">
            <label htmlFor="month-product-id">{FIELD_LABELS.monthProductId}</label>
            <input
              id="month-product-id"
              type="text"
              value={draft.monthProductId}
              disabled={saving}
              onChange={(event) => edit({ monthProductId: event.target.value })}
              required
            />
          </div>
        ) : null}
        {draft && editing === "year" ? (
          <div className="field">
            <label htmlFor="year-product-id">{FIELD_LABELS.yearProductId}</label>
            <input
              id="year-product-id"
              type="text"
              value={draft.yearProductId}
              disabled={saving}
              onChange={(event) => edit({ yearProductId: event.target.value })}
              required
            />
          </div>
        ) : null}
        {draft && editing === "trial" ? (
          <>
            <div className="field field-switch">
              <span>{FIELD_LABELS.trialEnabled}</span>
              <Switch
                checked={draft.trialEnabled}
                label={FIELD_LABELS.trialEnabled}
                disabled={saving}
                onCheckedChange={(trialEnabled) => edit({ trialEnabled })}
              />
            </div>
            <div className="field">
              <label htmlFor="trial-days">{FIELD_LABELS.trialDays}</label>
              <input
                id="trial-days"
                type="number"
                min={0}
                step={1}
                value={draft.trialDays}
                disabled={saving}
                onChange={(event) =>
                  edit({ trialDays: Number.parseInt(event.target.value, 10) || 0 })
                }
                required
              />
            </div>
          </>
        ) : null}
        <ReasonField
          id="offer-reason"
          label="Reason"
          value={reason}
          onChange={setReason}
          disabled={saving}
        />
      </Sheet>
    </div>
  );
}

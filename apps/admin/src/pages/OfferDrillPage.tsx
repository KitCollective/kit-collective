import { type Offer, offerSchema } from "@kit/api-contract";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { BackLink } from "../components/BackLink.js";
import { ConfirmSheet } from "../components/ConfirmSheet.js";
import { Switch } from "../components/Switch.js";

const FIELD_LABELS = {
  monthProductId: "Month IAP product id",
  yearProductId: "Year IAP product id",
  trialEnabled: "Trial on",
  trialDays: "Trial days",
} satisfies Record<keyof Offer, string>;

const FIELDS = ["monthProductId", "yearProductId", "trialEnabled", "trialDays"] as const;

function shown(value: Offer[keyof Offer]): string {
  if (typeof value === "boolean") {
    return value ? "On" : "Off";
  }
  return String(value);
}

export function OfferDrillPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [saved, setSaved] = useState<Offer | null>(null);
  const [edited, setEdited] = useState<Offer | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    apiFetch<Offer>("/admin/billing/offer", { token })
      .then((body) => {
        const offer = offerSchema.parse(body);
        if (cancelled) {
          return;
        }
        setSaved(offer);
        setEdited(offer);
        setError(null);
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

  const changed = saved && edited ? FIELDS.filter((field) => saved[field] !== edited[field]) : [];

  function edit(change: Partial<Offer>) {
    setEdited((current) => (current ? { ...current, ...change } : current));
    setNotice(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (changed.length > 0) {
      setConfirmOpen(true);
    }
  }

  async function saveOffer() {
    if (!token || !edited) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await apiFetch<Offer>("/admin/billing/offer", {
        token,
        method: "PATCH",
        body: JSON.stringify(edited),
      });
      const offer = offerSchema.parse(updated);
      setSaved(offer);
      setEdited(offer);
      setNotice("Offer saved.");
    } catch (submitError) {
      setSaveError(submitError instanceof Error ? submitError.message : "Failed to save offer");
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  }

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/collectors" />
        <h2>Offers</h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {saveError ? (
        <div className="banner-error" role="alert">
          {saveError}
        </div>
      ) : null}
      {notice ? (
        <div className="banner-success" role="status">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <p className="type-body">Loading offer…</p>
      ) : edited ? (
        <form className="offer-form" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="month-product-id">Month IAP product id</label>
            <input
              id="month-product-id"
              type="text"
              value={edited.monthProductId}
              onChange={(event) => edit({ monthProductId: event.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="year-product-id">Year IAP product id</label>
            <input
              id="year-product-id"
              type="text"
              value={edited.yearProductId}
              onChange={(event) => edit({ yearProductId: event.target.value })}
              required
            />
          </div>
          <div className="field field-switch">
            <span id="trial-enabled-label">Trial on</span>
            <Switch
              checked={edited.trialEnabled}
              label="Trial on"
              onCheckedChange={(trialEnabled) => edit({ trialEnabled })}
            />
          </div>
          <div className="field">
            <label htmlFor="trial-days">Trial days</label>
            <input
              id="trial-days"
              type="number"
              min={0}
              step={1}
              value={edited.trialDays}
              onChange={(event) =>
                edit({ trialDays: Number.parseInt(event.target.value, 10) || 0 })
              }
              required
            />
          </div>
          <div className="toolbar toolbar--actions">
            <button
              type="button"
              className="btn btn-tertiary"
              onClick={() => navigate("/collectors")}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={changed.length === 0}>
              Save
            </button>
          </div>
        </form>
      ) : null}

      <ConfirmSheet
        open={confirmOpen}
        title="Save Offer?"
        description="The new values are live as soon as you save."
        confirmLabel="Save Offer"
        confirmTone="primary"
        confirming={saving}
        onClose={() => {
          if (!saving) {
            setConfirmOpen(false);
          }
        }}
        onConfirm={saveOffer}
      >
        {saved && edited ? (
          <table className="data-table sheet-changes">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Now</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((field) => (
                <tr key={field}>
                  <th scope="row">{FIELD_LABELS[field]}</th>
                  <td>{shown(saved[field])}</td>
                  <td>{shown(edited[field])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </ConfirmSheet>
    </div>
  );
}

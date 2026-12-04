import {
  type AdminIngestStartPreview,
  type AdminIngestStartRequest,
  adminIngestJobRowSchema,
  adminIngestOrganizationListSchema,
  adminIngestStartPreviewSchema,
} from "@kit/api-contract";
import { useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../auth/AuthProvider.js";
import { ConfirmSheet } from "./ConfirmSheet.js";

type Picked = { id: string; name: string };
type ScopeKind = "clubs" | "season_range";

/**
 * "Start job" on the Ingest page (ticket 36): pick clubs or national teams, or a season range,
 * check what the job would take against the budget, then start it.
 */
export function StartIngestJob({ onStarted }: { onStarted: () => void }) {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ScopeKind>("clubs");
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Picked[]>([]);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [seasonFrom, setSeasonFrom] = useState("");
  const [seasonTo, setSeasonTo] = useState("");
  const [cap, setCap] = useState("");
  const [preview, setPreview] = useState<AdminIngestStartPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Any change to what would be started asks for a new check.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these are the triggers, not values read.
  useEffect(() => {
    setPreview(null);
  }, [kind, picked, seasonFrom, seasonTo, cap]);

  useEffect(() => {
    const q = search.trim();
    if (!token || q.length < 2) {
      setFound([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      apiFetch(`/admin/ingest/organizations?q=${encodeURIComponent(q)}`, { token })
        .then((body) => {
          if (active) {
            setFound(adminIngestOrganizationListSchema.parse(body).rows);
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
  }, [search, token]);

  function request(dryRun: boolean): AdminIngestStartRequest | null {
    const maxCredits = cap.trim() === "" ? undefined : Number(cap);
    if (maxCredits !== undefined && !(Number.isInteger(maxCredits) && maxCredits > 0)) {
      return null;
    }
    const from = seasonFrom.trim();
    const to = seasonTo.trim();
    if (kind === "clubs") {
      if (picked.length === 0) {
        return null;
      }
      return {
        scope: {
          kind: "clubs",
          orgIds: picked.map((item) => item.id),
          ...(from ? { seasonFrom: from } : {}),
          ...(to ? { seasonTo: to } : {}),
        },
        mode: "fetch",
        maxCredits,
        dryRun,
      };
    }
    if (!from || !to) {
      return null;
    }
    return {
      scope: {
        kind: "season_range",
        from,
        to,
        ...(picked.length > 0 ? { orgIds: picked.map((item) => item.id) } : {}),
      },
      mode: "fetch",
      maxCredits,
      dryRun,
    };
  }

  async function send(dryRun: boolean) {
    const body = request(dryRun);
    if (!token || !body) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const answer = await apiFetch("/admin/ingest/jobs", {
        token,
        method: "POST",
        body: JSON.stringify(body),
      });
      if (dryRun) {
        setPreview(adminIngestStartPreviewSchema.parse(answer));
      } else {
        adminIngestJobRowSchema.parse(answer);
        setOpen(false);
        onStarted();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The job could not be started");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setKind("clubs");
    setSearch("");
    setFound([]);
    setPicked([]);
    setSeasonFrom("");
    setSeasonTo("");
    setCap("");
    setPreview(null);
    setError(null);
  }

  const ready = request(false) !== null;

  return (
    <>
      <button
        type="button"
        className="btn btn-primary btn-primary--auto"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        Start job
      </button>

      <ConfirmSheet
        open={open}
        title="Start an ingest job"
        description="Pick what to fetch and check what it takes. Starting uses credits and is kept in the audit log."
        confirmLabel="Start job"
        confirmTone="primary"
        confirming={busy}
        confirmDisabled={!preview || preview.refusal !== null}
        onClose={() => {
          if (!busy) {
            setOpen(false);
          }
        }}
        onConfirm={() => void send(false)}
      >
        {error ? <div className="banner-error">{error}</div> : null}
        <fieldset className="field field-choices">
          <legend>Scope</legend>
          <label>
            <input
              type="radio"
              name="ingest-scope"
              value="clubs"
              checked={kind === "clubs"}
              disabled={busy}
              onChange={() => setKind("clubs")}
            />
            Clubs or national teams
          </label>
          <label>
            <input
              type="radio"
              name="ingest-scope"
              value="season_range"
              checked={kind === "season_range"}
              disabled={busy}
              onChange={() => setKind("season_range")}
            />
            Season range
          </label>
        </fieldset>

        <div className="field">
          <label htmlFor="ingest-org-search">
            {kind === "clubs" ? "Clubs or national teams" : "Only these clubs (optional)"}
          </label>
          <input
            id="ingest-org-search"
            type="search"
            value={search}
            disabled={busy}
            placeholder="Search by name"
            onChange={(event) => setSearch(event.target.value)}
          />
          {found.length > 0 ? (
            <ul className="pick-list" aria-label="Matches">
              {found
                .filter((item) => !picked.some((chosen) => chosen.id === item.id))
                .map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="btn btn-tertiary"
                      onClick={() => setPicked((current) => [...current, item])}
                    >
                      {`Add ${item.name}`}
                    </button>
                  </li>
                ))}
            </ul>
          ) : null}
          {picked.length > 0 ? (
            <ul className="pick-list" aria-label="Picked">
              {picked.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="chip"
                    aria-label={`Remove ${item.name}`}
                    onClick={() =>
                      setPicked((current) => current.filter((chosen) => chosen.id !== item.id))
                    }
                  >
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="ingest-season-from">
            {kind === "clubs" ? "From season (optional)" : "From season"}
          </label>
          <input
            id="ingest-season-from"
            value={seasonFrom}
            disabled={busy}
            placeholder="2010/11"
            onChange={(event) => setSeasonFrom(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="ingest-season-to">
            {kind === "clubs" ? "To season (optional)" : "To season"}
          </label>
          <input
            id="ingest-season-to"
            value={seasonTo}
            disabled={busy}
            placeholder="2012/13"
            onChange={(event) => setSeasonTo(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="ingest-cap">Credit cap (optional)</label>
          <input
            id="ingest-cap"
            inputMode="numeric"
            value={cap}
            disabled={busy}
            onChange={(event) => setCap(event.target.value)}
          />
        </div>

        <div className="toolbar toolbar--actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy || !ready}
            onClick={() => void send(true)}
          >
            Check pages and credits
          </button>
        </div>
        {preview ? (
          <section aria-label="Check">
            <p className="type-body">
              {`${preview.pages} ${preview.pages === 1 ? "page" : "pages"}, ${preview.creditsEstimated} credits. ${
                preview.creditsRemainingThisMonth === null
                  ? "No monthly budget is set."
                  : `${preview.creditsRemainingThisMonth} credits remain this month.`
              }`}
            </p>
            {preview.refusal ? <div className="banner-error">{preview.refusal}</div> : null}
          </section>
        ) : null}
      </ConfirmSheet>
    </>
  );
}

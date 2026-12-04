import {
  type AdminIngestJobRow,
  adminIngestJobItemListSchema,
  adminIngestJobRowSchema,
  type IngestJobControl,
} from "@kit/api-contract";
import { INGEST_ITEM_STATUSES, type IngestJobStatus } from "@kit/domain";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { BackLink } from "../components/BackLink.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { Sheet } from "../components/Sheet.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import { useToast } from "../components/Toast.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import {
  formatIngestCredits,
  formatIngestItemStatus,
  formatIngestItems,
  formatIngestJobStatus,
  formatIngestRequester,
  formatIngestScope,
} from "./ingest-labels.js";

/** The controls a job's status allows; the API refuses the rest (ticket 35). */
const CONTROLS_FOR: Record<IngestJobStatus, IngestJobControl[]> = {
  queued: ["pause", "cancel"],
  running: ["pause", "cancel"],
  paused: ["resume", "cancel"],
  paused_blocked: ["resume", "cancel"],
  completed: ["retry"],
  failed: ["retry"],
  cancelled: ["retry"],
};

/** The audit action each control writes, and what its toast says (ticket 42). */
const CONTROL_PAST = {
  pause: "paused",
  resume: "resumed",
  cancel: "cancelled",
  retry: "retried",
} as const satisfies Record<IngestJobControl, string>;

const CONTROL_DONE: Record<IngestJobControl, string> = {
  pause: "Job paused.",
  resume: "Job resumed.",
  cancel: "Job cancelled.",
  retry: "Job queued again.",
};

const CONTROL_COPY: Record<
  IngestJobControl,
  { label: string; title: string; description: string; tone: "primary" | "destructive" }
> = {
  pause: {
    label: "Pause",
    title: "Pause this job?",
    description: "No new batch starts. A batch already fetching finishes first. You can resume it.",
    tone: "primary",
  },
  resume: {
    label: "Resume",
    title: "Resume this job?",
    description: "The job is queued again and fetches its remaining pages, using credits.",
    tone: "primary",
  },
  cancel: {
    label: "Cancel job",
    title: "Cancel this job?",
    description:
      "Pages not yet fetched are cancelled. Pages already fetched stay. You can retry it later.",
    tone: "destructive",
  },
  retry: {
    label: "Retry",
    title: "Retry this job?",
    description:
      "Failed, quarantined and cancelled pages are queued again. A page already fetched is parsed again without credits.",
    tone: "primary",
  },
};

const ITEM_COLUMNS = 5;

/** One ingest job: its facts, its pages by state, and the controls its status allows. */
/** The stored codes a job's controls and the fetch worker write; anything else is a sentence already. */
const STATUS_REASONS: Record<string, string> = {
  paused_by_admin: "Paused by Staff.",
  cancelled_by_admin: "Cancelled by Staff.",
  retry: "Queued again by Staff.",
  credit_cap_reached: "Paused: the job reached its credit cap.",
  firecrawl_payment_required: "Paused: Firecrawl needs payment.",
  firecrawl_auth_failed: "Paused: Firecrawl refused our key.",
};

function statusReasonSentence(reason: string): string {
  return Object.entries(STATUS_REASONS).find(([code]) => code === reason)?.[1] ?? reason;
}

export function IngestJobPage() {
  const { jobId } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const { params: address, page, change } = useListAddress();
  const itemStatus = oneOf(INGEST_ITEM_STATUSES, address.get("item_status"));
  const [revision, setRevision] = useState(0);
  const [confirming, setConfirming] = useState<IngestJobControl | null>(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const job = useApiResource(
    jobId ? `/admin/ingest/jobs/${jobId}` : null,
    adminIngestJobRowSchema,
    { failure: "Failed to load the job", revision },
  );
  const query = pageParams(page);
  if (itemStatus) {
    query.set("status", itemStatus);
  }
  const items = useApiResource(
    jobId ? `/admin/ingest/jobs/${jobId}/items?${query}` : null,
    adminIngestJobItemListSchema,
    { failure: "Failed to load the job's pages", revision },
  );

  async function run(control: IngestJobControl) {
    if (!token || !jobId) {
      return;
    }
    setRunning(true);
    setFailure(null);
    try {
      await apiFetch(`/admin/ingest/jobs/${jobId}/${control}`, { token, method: "POST" });
      setConfirming(null);
      toast.show({
        message: CONTROL_DONE[control],
        audit: {
          action: `ingest_job.${CONTROL_PAST[control]}`,
          targetType: "ingest_job",
          targetId: jobId,
        },
      });
      setRevision((value) => value + 1);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The job could not be changed");
    } finally {
      setRunning(false);
    }
  }

  const data: AdminIngestJobRow | null = job.data;
  const copy = confirming ? CONTROL_COPY[confirming] : null;

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/ingest" />
        <h2>{data ? formatIngestScope(data.scope) : "Ingest job"}</h2>
      </div>

      {job.error ? <div className="banner-error">{job.error}</div> : null}
      {job.loading ? <p className="type-body">Loading the job…</p> : null}

      {data ? (
        <>
          <section className="summary-panel" aria-label="Job">
            <dl className="stats-row">
              <div>
                <dt>Status</dt>
                <dd className="type-mono">{formatIngestJobStatus(data.status)}</dd>
              </div>
              <div>
                <dt>Mode</dt>
                <dd className="type-mono">{data.mode}</dd>
              </div>
              <div>
                <dt>Credits</dt>
                <dd className="type-mono">{formatIngestCredits(data)}</dd>
              </div>
              <div>
                <dt>Requested by</dt>
                <dd className="type-mono">{formatIngestRequester(data)}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd className="type-mono">{formatAuthDateTime(data.createdAt)}</dd>
              </div>
            </dl>
            {data.statusReason ? (
              <p className="type-body">{statusReasonSentence(data.statusReason)}</p>
            ) : null}
            <p className="type-caption">{formatIngestItems(data)}</p>
            <div className="toolbar toolbar--actions">
              {CONTROLS_FOR[data.status].map((control) => (
                <button
                  key={control}
                  type="button"
                  className={
                    CONTROL_COPY[control].tone === "destructive"
                      ? "btn btn-destructive"
                      : "btn btn-secondary"
                  }
                  onClick={() => {
                    setFailure(null);
                    setConfirming(control);
                  }}
                >
                  {CONTROL_COPY[control].label}
                </button>
              ))}
            </div>
          </section>

          <section className="section-block">
            <h3 className="section-title">Pages</h3>
            <div className="toolbar audit-filters">
              <div className="field season-field">
                <label htmlFor="ingest-item-status">State</label>
                <select
                  id="ingest-item-status"
                  value={itemStatus ?? ""}
                  onChange={(event) => change({ set: { item_status: event.target.value || null } })}
                >
                  <option value="">All pages</option>
                  {INGEST_ITEM_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {formatIngestItemStatus(value)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {items.error ? <div className="banner-error">{items.error}</div> : null}
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Page</th>
                    <th scope="col">State</th>
                    <th scope="col">Last error</th>
                    <th scope="col">Attempts</th>
                    <th scope="col">Changed</th>
                  </tr>
                </thead>
                <tbody>
                  {items.loading ? (
                    <tr>
                      <td colSpan={ITEM_COLUMNS}>
                        <div className="empty-state data-table-empty">Loading pages…</div>
                      </td>
                    </tr>
                  ) : items.error ? (
                    <tr>
                      <td colSpan={ITEM_COLUMNS}>
                        <div className="empty-state data-table-empty">Could not be loaded.</div>
                      </td>
                    </tr>
                  ) : !items.data || items.data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={ITEM_COLUMNS}>
                        <div className="empty-state data-table-empty">
                          <h2>No pages</h2>
                          <p>No page of this job is in this state.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    items.data.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="data-table-primary">{row.url}</td>
                        <td>{formatIngestItemStatus(row.status)}</td>
                        <td className="data-table-mono">{row.lastErrorCode ?? "—"}</td>
                        <td className="data-table-mono">{row.attempts}</td>
                        <td className="data-table-meta">{formatAuthDateTime(row.updatedAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              label="pages"
              page={page}
              list={items.data}
              loading={items.loading}
              onPage={(next) => change({ page: next })}
            />
          </section>
        </>
      ) : null}

      <Sheet
        open={confirming !== null}
        title={copy?.title ?? ""}
        description={copy?.description ?? ""}
        confirmLabel={copy?.label ?? ""}
        confirmTone={copy?.tone === "primary" ? "primary" : undefined}
        confirming={running}
        onClose={() => {
          if (!running) {
            setConfirming(null);
          }
        }}
        onConfirm={() => {
          if (confirming) {
            void run(confirming);
          }
        }}
      >
        {failure ? <div className="banner-error">{failure}</div> : null}
      </Sheet>
    </div>
  );
}

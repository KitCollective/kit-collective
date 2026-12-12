import {
  type AdminVisionFailedJobRow,
  type AdminVisionImproveRow,
  type AdminVisionLabelIdentity,
  type AdminVisionLabelList,
  type AdminVisionLabelRow,
  adminVisionFailedJobListSchema,
  adminVisionImproveListSchema,
  adminVisionImproveRowSchema,
  adminVisionLabelListSchema,
} from "@kit/api-contract";
import {
  VISION_EVAL_CLASSES,
  VISION_IMPROVE_KIND_OUTCOME,
  VISION_IMPROVE_STATUSES,
  VISION_OUTCOME_WORDS,
  type VisionImproveStatus,
} from "@kit/domain";
import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "../components/AuthenticatedImage.js";
import { DataTable, type DataTableColumn, facetValues } from "../components/DataTable.js";
import { oneOf, onlyPicked, useListAddress } from "../components/list-address.js";
import { ReasonField } from "../components/ReasonField.js";
import { Segmented } from "../components/Segmented.js";
import { Sheet } from "../components/Sheet.js";
import { useToast } from "../components/Toast.js";

/** Rows per page on both views (docs/design-system.md, Revision 2026-12-04). */
export const VISION_PAGE_SIZE = 25;

const VIEWS = ["saves", "proposals", "failed"] as const;
type View = (typeof VIEWS)[number];
type ViewCounts = AdminVisionLabelList["views"];

const STATUS_WORDS: Record<VisionImproveStatus, string> = {
  proposed: "Open",
  applied: "Applied",
  noted: "Noted",
  dismissed: "Dismissed",
};

/** The three fields a Save is judged on: club or national team, season and type. */
const JUDGED_FIELDS = ["side", "season", "type"] as const;

function sideLabel(identity: AdminVisionLabelIdentity): string | undefined {
  return identity.clubLabel ?? identity.nationalTeamLabel;
}

function identityText(identity: AdminVisionLabelIdentity): string {
  const parts = [
    sideLabel(identity),
    identity.seasonLabel,
    identity.type,
    identity.catalogKitLabel,
    identity.playerLabel,
    identity.patchLabel,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : "—";
}

/** A value of a suggestion, struck through when Vision had it wrong. */
function judged(value: string | undefined, right: boolean): ReactNode {
  if (!value) {
    return "—";
  }
  return right ? value : <del>{value}</del>;
}

function saveLabel(row: AdminVisionLabelRow): string {
  const saved = [sideLabel(row.selected), row.selected.seasonLabel, row.selected.type]
    .filter(Boolean)
    .join(" ");
  return `${saved || "Save"}, ${VISION_OUTCOME_WORDS[row.class]}`;
}

function proposalLabel(row: AdminVisionImproveRow): string {
  return `${identityText(row.suggested)} → ${identityText(row.selected)}`;
}

function Ratio({ right, of }: { right: number; of: number }) {
  return (
    <span className="ratio-cell">
      <span className="ratio-bar" aria-hidden="true">
        <span className="ratio-bar-fill" style={{ width: `${Math.round((right / of) * 100)}%` }} />
      </span>
      <span className="type-mono">{`${right}/${of}`}</span>
    </span>
  );
}

function saveColumns(token: string | null): DataTableColumn<AdminVisionLabelRow>[] {
  return [
    {
      key: "saved",
      header: "Saved",
      identity: true,
      cell: (row) => (
        <div className="identity-cell">
          <span className="jersey-slot">
            {row.photoPath && token ? (
              <AuthenticatedImage path={row.photoPath} token={token} />
            ) : null}
          </span>
          <div>
            <div className="data-table-primary">{sideLabel(row.selected) ?? "—"}</div>
            <div className="data-table-meta type-mono">
              {[row.selected.seasonLabel, row.selected.type].filter(Boolean).join(" · ") || "—"}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "suggested",
      header: "Suggested",
      cell: (row) =>
        sideLabel(row.suggested) || row.suggested.seasonLabel || row.suggested.type ? (
          <div>
            <div className="data-table-primary">
              {judged(sideLabel(row.suggested), row.fieldHits.side)}
            </div>
            <div className="data-table-meta type-mono">
              {judged(row.suggested.seasonLabel, row.fieldHits.season)}
              {" · "}
              {judged(row.suggested.type, row.fieldHits.type)}
            </div>
          </div>
        ) : (
          "—"
        ),
    },
    {
      key: "right",
      header: "Right",
      cell: (row) => (
        <Ratio
          right={JUDGED_FIELDS.filter((field) => row.fieldHits[field]).length}
          of={JUDGED_FIELDS.length}
        />
      ),
    },
    {
      key: "outcome",
      header: "Outcome",
      cell: (row) => <span className="status-pill">{VISION_OUTCOME_WORDS[row.class]}</span>,
    },
    {
      key: "date",
      header: "Date",
      cell: (row) => <span className="type-mono">{row.createdAt.slice(0, 10)}</span>,
    },
  ];
}

const PROPOSAL_COLUMNS: DataTableColumn<AdminVisionImproveRow>[] = [
  {
    key: "suggested",
    header: "Suggested",
    identity: true,
    cell: (row) => <span className="data-table-primary">{identityText(row.suggested)}</span>,
  },
  { key: "selected", header: "Saved as", cell: (row) => identityText(row.selected) },
  {
    key: "miss",
    header: "Miss",
    cell: (row) => VISION_OUTCOME_WORDS[VISION_IMPROVE_KIND_OUTCOME[row.kind]],
  },
  { key: "count", header: "Seen in", numeric: true, cell: (row) => row.count },
  {
    key: "lastSeen",
    header: "Last seen",
    cell: (row) => <span className="type-mono">{row.lastSeenAt.slice(0, 10)}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <span className="status-pill">{STATUS_WORDS[row.status]}</span>,
  },
];

const JOB_TYPE_WORDS: Record<AdminVisionFailedJobRow["type"], string> = {
  group: "Group",
  identify: "Identify",
};

const FAILED_COLUMNS: DataTableColumn<AdminVisionFailedJobRow>[] = [
  {
    key: "job",
    header: "Job",
    identity: true,
    cell: (row) => <span className="type-mono">{row.jobId}</span>,
  },
  { key: "type", header: "Type", cell: (row) => JOB_TYPE_WORDS[row.type] },
  {
    key: "code",
    header: "Code",
    cell: (row) => <span className="type-mono">{row.code ?? "—"}</span>,
  },
  { key: "attempts", header: "Tries", numeric: true, cell: (row) => row.attempts },
  {
    key: "failed",
    header: "Failed",
    cell: (row) => <span className="type-mono">{row.updatedAt.slice(0, 10)}</span>,
  },
  {
    key: "queued",
    header: "Queued",
    cell: (row) => <span className="type-mono">{row.createdAt.slice(0, 10)}</span>,
  },
];

/** Why suggestions missed over the last 30 days: a ranked list with a bar per reason, no chart. */
function MissRanking({ misses }: { misses: AdminVisionLabelList["misses"] }) {
  const all = misses.reduce((sum, miss) => sum + miss.count, 0);
  return (
    <section className="miss-ranking" aria-labelledby="miss-ranking-title">
      <h3 id="miss-ranking-title" className="type-heading-sm">
        Why suggestions missed, last 30 days
      </h3>
      {misses.length === 0 ? (
        <p className="type-body-dense">No misses in the last 30 days.</p>
      ) : (
        <ol className="miss-ranking-list">
          {misses.map((miss) => (
            <li key={miss.class}>
              <span>{VISION_OUTCOME_WORDS[miss.class]}</span>
              <span className="ratio-bar" aria-hidden="true">
                <span
                  className="ratio-bar-fill"
                  style={{ width: `${Math.round((miss.count / all) * 100)}%` }}
                />
              </span>
              <span className="type-mono">{miss.count}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ViewSwitch({
  view,
  counts,
  onChange,
}: {
  view: View;
  counts: ViewCounts | undefined;
  onChange: (view: View) => void;
}) {
  return (
    <Segmented
      label="Vision Matcher views"
      value={view}
      options={[
        { value: "saves", label: "Saves", count: counts?.saves },
        { value: "proposals", label: "Proposals", count: counts?.proposals },
        { value: "failed", label: "Failed jobs", count: counts?.failed },
      ]}
      onChange={onChange}
    />
  );
}

type Address = ReturnType<typeof useListAddress>;

function SavesView({
  address,
  switcher,
}: {
  address: Address;
  switcher: (counts?: ViewCounts) => ReactNode;
}) {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { params, page, change } = address;
  const outcome = oneOf(VISION_EVAL_CLASSES, params.get("class")) ?? null;
  const [revision, setRevision] = useState(0);
  const query = new URLSearchParams({
    limit: String(VISION_PAGE_SIZE),
    offset: String(page * VISION_PAGE_SIZE),
  });
  if (outcome) query.set("class", outcome);
  const { data, error, loading } = useApiResource(
    `/admin/vision/labels?${query}`,
    adminVisionLabelListSchema,
    { failure: "Failed to load the Saves", revision },
  );

  return (
    <DataTable
      label="Saves"
      noun="Saves"
      columns={saveColumns(token)}
      rows={data?.rows ?? null}
      rowKey={(row) => row.jobId}
      rowLabel={saveLabel}
      menu={(row) =>
        row.userJersey
          ? [
              {
                label: "Open jersey",
                onSelect: () =>
                  navigate(`/collectors/${row.userJersey?.userId}/jerseys/${row.userJersey?.id}`),
              },
            ]
          : []
      }
      loading={loading}
      error={error}
      onRetry={() => setRevision((value) => value + 1)}
      sort={null}
      onSort={() => {}}
      page={page}
      pageSize={VISION_PAGE_SIZE}
      total={data?.total ?? 0}
      totalAll={data?.totalAll ?? 0}
      onPage={(next) => change({ page: next })}
      above={
        <>
          {switcher(data?.views)}
          {data ? <MissRanking misses={data.misses} /> : null}
        </>
      }
      filters={[
        {
          key: "outcome",
          label: "Outcome",
          values: facetValues(
            data?.facets.outcome,
            outcome ? [outcome] : [],
            (value) => VISION_OUTCOME_WORDS[value],
          ),
          selected: outcome ? [outcome] : [],
          onChange: (next) => change({ set: { class: onlyPicked(outcome, next) } }),
        },
      ]}
      onClearFilters={() => change({ set: { class: null } })}
      empty={{
        title: outcome ? `No Saves with ${VISION_OUTCOME_WORDS[outcome]}` : "No Saves yet",
        body: "A Save appears here when a Collector saves a jersey after a Vision suggestion.",
      }}
    />
  );
}

/** What Apply does to a proposal of this kind, in one paragraph. */
function applyConsequence(row: AdminVisionImproveRow): string {
  switch (row.kind) {
    case "alias":
      return `Vision reads “${row.text ?? ""}” as ${identityText(row.selected)} from now on${
        row.entityType === "club" ? ", and the alias shows on the team's page" : ""
      }. It is kept in the audit log.`;
    case "seed":
      return "It is noted for the catalog seed backlog; nothing in the catalog changes now. It is kept in the audit log.";
    case "prompt":
      return "It is noted for the next prompt change; Vision matches as it does until then. It is kept in the audit log.";
    default: {
      const exhaustive: never = row.kind;
      return exhaustive;
    }
  }
}

function ProposalsView({
  address,
  switcher,
}: {
  address: Address;
  switcher: (counts?: ViewCounts) => ReactNode;
}) {
  const { token } = useAuth();
  const toast = useToast();
  const { params, page, change } = address;
  const status = oneOf(VISION_IMPROVE_STATUSES, params.get("status")) ?? "proposed";
  const [revision, setRevision] = useState(0);
  const [deciding, setDeciding] = useState<{
    row: AdminVisionImproveRow;
    action: "apply" | "dismiss";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const query = new URLSearchParams({
    limit: String(VISION_PAGE_SIZE),
    offset: String(page * VISION_PAGE_SIZE),
  });
  if (status !== "proposed") query.set("status", status);
  const { data, error, loading } = useApiResource(
    `/admin/vision/improve?${query}`,
    adminVisionImproveListSchema,
    { failure: "Failed to load the proposals", revision },
  );

  // The last proposal of the last page was decided: show the page that is now last.
  const last = data ? Math.max(0, Math.ceil(data.total / VISION_PAGE_SIZE) - 1) : page;
  useEffect(() => {
    if (page > last) {
      change({ page: last, replace: true });
    }
  }, [page, last, change]);

  function decide(row: AdminVisionImproveRow, action: "apply" | "dismiss") {
    setReason("");
    setFailure(null);
    setDeciding({ row, action });
  }

  async function confirm() {
    if (!token || !deciding) {
      return;
    }
    const { row, action } = deciding;
    setBusy(true);
    setFailure(null);
    try {
      adminVisionImproveRowSchema.parse(
        await apiFetch(`/admin/vision/improve/${row.id}/${action}`, {
          token,
          method: "POST",
          body: JSON.stringify({ reason: reason.trim() }),
        }),
      );
      setDeciding(null);
      toast.show({
        message: action === "apply" ? "Proposal applied." : "Proposal dismissed.",
        audit: {
          action: action === "apply" ? "vision_improve.applied" : "vision_improve.dismissed",
          targetType: "vision_improve",
          targetId: row.id,
        },
      });
    } catch (refused) {
      setFailure(refused instanceof Error ? refused.message : "Failed to decide the proposal");
    } finally {
      // Also after a refusal: someone else may have decided it.
      setRevision((value) => value + 1);
      setBusy(false);
    }
  }

  return (
    <>
      <DataTable
        label="Proposals"
        noun="proposals"
        columns={PROPOSAL_COLUMNS}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={proposalLabel}
        menu={(row) =>
          row.status === "proposed"
            ? [
                { label: "Apply", onSelect: () => decide(row, "apply") },
                { label: "Dismiss", onSelect: () => decide(row, "dismiss") },
              ]
            : []
        }
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={VISION_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        above={switcher(data?.views)}
        filters={[
          {
            key: "status",
            label: "Status",
            values: facetValues(data?.facets.status, [status], (value) => STATUS_WORDS[value]),
            selected: [status],
            onChange: (next) => {
              const picked = onlyPicked(status, next);
              change({ set: { status: picked === "proposed" ? null : picked } });
            },
          },
        ]}
        onClearFilters={() => change({ set: { status: null } })}
        empty={{
          title: `No ${STATUS_WORDS[status].toLowerCase()} proposals`,
          body: "A proposal appears when the same miss repeats across Saves.",
        }}
      />

      <Sheet
        open={deciding !== null}
        title={deciding?.action === "dismiss" ? "Dismiss this proposal?" : "Apply this proposal?"}
        description={
          !deciding || deciding.action === "dismiss"
            ? "It leaves the open proposals and Vision keeps matching as it does. It is kept in the audit log."
            : applyConsequence(deciding.row)
        }
        changes={
          deciding
            ? [
                {
                  label: "Status",
                  now: STATUS_WORDS.proposed,
                  after:
                    deciding.action === "dismiss"
                      ? STATUS_WORDS.dismissed
                      : deciding.row.kind === "alias"
                        ? STATUS_WORDS.applied
                        : STATUS_WORDS.noted,
                },
              ]
            : []
        }
        confirmLabel={deciding?.action === "dismiss" ? "Dismiss" : "Apply"}
        confirmTone="primary"
        confirming={busy}
        confirmDisabled={reason.trim().length === 0}
        onClose={() => {
          if (!busy) {
            setDeciding(null);
          }
        }}
        onConfirm={() => void confirm()}
      >
        {failure ? <div className="banner-error">{failure}</div> : null}
        <ReasonField
          id="proposal-reason"
          label="Reason"
          value={reason}
          disabled={busy}
          onChange={setReason}
        />
      </Sheet>
    </>
  );
}

/** Vision jobs that failed their last try, each with why (ADR-0093). Read only. */
function FailedView({
  address,
  switcher,
}: {
  address: Address;
  switcher: (counts?: ViewCounts) => ReactNode;
}) {
  const { page, change } = address;
  const [revision, setRevision] = useState(0);
  const query = new URLSearchParams({
    limit: String(VISION_PAGE_SIZE),
    offset: String(page * VISION_PAGE_SIZE),
  });
  const { data, error, loading } = useApiResource(
    `/admin/vision/failed?${query}`,
    adminVisionFailedJobListSchema,
    { failure: "Failed to load the failed jobs", revision },
  );

  return (
    <DataTable
      label="Failed jobs"
      noun="failed jobs"
      columns={FAILED_COLUMNS}
      rows={data?.rows ?? null}
      rowKey={(row) => row.jobId}
      rowLabel={(row) => `${JOB_TYPE_WORDS[row.type]} job ${row.jobId}`}
      loading={loading}
      error={error}
      onRetry={() => setRevision((value) => value + 1)}
      sort={null}
      onSort={() => {}}
      page={page}
      pageSize={VISION_PAGE_SIZE}
      total={data?.total ?? 0}
      totalAll={data?.totalAll ?? 0}
      onPage={(next) => change({ page: next })}
      above={switcher(data?.views)}
      empty={{
        title: "No failed jobs",
        body: "A Vision job appears here when it fails its last try.",
      }}
    />
  );
}

/**
 * The Vision Matcher (ticket 48): Saves, with why suggestions missed over the last 30 days, and the
 * proposals that would fix a repeated miss, as two views of one place.
 */
export function VisionMatcherPage() {
  const address = useListAddress();
  const view = oneOf(VIEWS, address.params.get("view")) ?? "saves";
  const switcher = (counts?: ViewCounts) => (
    <ViewSwitch
      view={view}
      counts={counts}
      onChange={(next) =>
        // A filter belongs to the view it was set in.
        address.change({ set: { view: next === "saves" ? null : next, class: null, status: null } })
      }
    />
  );
  return (
    <div className="list-page">
      {view === "saves" ? <SavesView address={address} switcher={switcher} /> : null}
      {view === "proposals" ? <ProposalsView address={address} switcher={switcher} /> : null}
      {view === "failed" ? <FailedView address={address} switcher={switcher} /> : null}
    </div>
  );
}

import {
  ADMIN_REPORT_ORIGINS,
  ADMIN_REPORT_REASON_VALUES,
  ADMIN_REPORT_SORTS,
  type AdminReportRow,
  adminReportTableSchema,
  REPORT_STATUSES,
  SORT_DIRECTIONS,
} from "@kit/api-contract";
import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { useAdminChrome } from "../components/AdminShell.js";
import { CloseReportSheet } from "../components/CloseReportSheet.js";
import { DataTable, type DataTableColumn, type SortState } from "../components/DataTable.js";
import { JerseyCell } from "../components/JerseyCell.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { Segmented } from "../components/Segmented.js";
import {
  formatReportStatus,
  reportJerseyMeta,
  reportName,
  reportPartyName,
} from "./report-labels.js";

/** Reports per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const REPORTS_PAGE_SIZE = 25;

const REASON_LABELS: Record<(typeof ADMIN_REPORT_REASON_VALUES)[number], string> = {
  written: "Written",
  none: "No reason",
};

const ORIGIN_LABELS: Record<(typeof ADMIN_REPORT_ORIGINS)[number], string> = {
  profile: "Profile",
  jersey: "Jersey",
  conversation: "Conversation",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long a report has been open, or was open until it was closed: "3 h", "5 d". */
export function formatOpenFor(createdAt: string, closedAt: string | null): string {
  const end = closedAt ? Date.parse(closedAt) : Date.now();
  const open = end - Date.parse(createdAt);
  if (open < MINUTE) {
    return "<1 min";
  }
  if (open < HOUR) {
    return `${Math.floor(open / MINUTE)} min`;
  }
  if (open < 2 * DAY) {
    return `${Math.floor(open / HOUR)} h`;
  }
  return `${Math.floor(open / DAY)} d`;
}

/** Where a report was filed from, as the filter names it. */
function originOf(row: AdminReportRow): (typeof ADMIN_REPORT_ORIGINS)[number] {
  if (row.userJersey) {
    return "jersey";
  }
  return row.conversationId ? "conversation" : "profile";
}

/** A filter's chosen values from the address, comma separated; values it cannot have are dropped. */
function chosen<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  return (raw ?? "").split(",").flatMap((value) => {
    const known = oneOf(allowed, value);
    return known ? [known] : [];
  });
}

function reportedCell(row: AdminReportRow, mark: (text: string) => ReactNode) {
  if (row.userJersey) {
    const jersey = row.userJersey.row;
    return jersey ? (
      <JerseyCell
        photoPath={jersey.photoPath ?? null}
        title={mark(jersey.clubLabel || "—")}
        meta={reportJerseyMeta(jersey)}
      />
    ) : (
      <JerseyCell photoPath={null} title="Jersey removed" />
    );
  }
  const handle = row.reported.handle;
  return (
    <div className="identity-cell">
      <span className="avatar-initials" aria-hidden="true">
        {handle ? handle.slice(0, 2).toUpperCase() : "—"}
      </span>
      <div>
        <div className="data-table-primary">
          {handle ? <>@{mark(handle)}</> : "Deleted collector"}
        </div>
        {row.reported.email ? <div className="data-table-meta">{row.reported.email}</div> : null}
      </div>
    </div>
  );
}

function columns(): DataTableColumn<AdminReportRow>[] {
  return [
    {
      key: "reported",
      header: "Reported",
      identity: true,
      cell: reportedCell,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (row, mark) =>
        row.reason ? (
          <span className="report-reason-line" title={row.reason}>
            {mark(row.reason)}
          </span>
        ) : (
          <span className="report-reason-line data-table-meta">No reason</span>
        ),
    },
    {
      key: "reporter",
      header: "Reporter",
      cell: (row, mark) =>
        row.reporter.handle ? <>@{mark(row.reporter.handle)}</> : reportPartyName(row.reporter),
    },
    {
      key: "from",
      header: "From",
      cell: (row) => ORIGIN_LABELS[originOf(row)],
    },
    {
      key: "open_for",
      header: "Open for",
      sortKey: "open_for",
      numeric: true,
      cell: (row) => formatOpenFor(row.createdAt, row.closedAt),
    },
  ];
}

/** The report queue on the shared data table (ticket 45): one status at a time. */
export function ReportsTable() {
  const navigate = useNavigate();
  const { reportsChanged } = useAdminChrome();
  const { params: address, page, q, change } = useListAddress();
  const status = oneOf(REPORT_STATUSES, address.get("view")) ?? "open";
  const sortKey = oneOf(ADMIN_REPORT_SORTS, address.get("sort"));
  const direction = oneOf(SORT_DIRECTIONS, address.get("direction")) ?? "asc";
  const sort: SortState = sortKey ? { key: sortKey, direction } : null;
  const reasons = chosen(address.get("reason"), ADMIN_REPORT_REASON_VALUES);
  const origins = chosen(address.get("from"), ADMIN_REPORT_ORIGINS);
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<AdminReportRow | null>(null);

  const query = new URLSearchParams({
    status,
    limit: String(REPORTS_PAGE_SIZE),
    offset: String(page * REPORTS_PAGE_SIZE),
  });
  if (q) query.set("q", q);
  for (const value of reasons) query.append("reason", value);
  for (const value of origins) query.append("from", value);
  if (sort) {
    query.set("sort", sort.key);
    query.set("direction", sort.direction);
  }
  const { data, error, loading } = useApiResource(
    `/admin/reports?${query}`,
    adminReportTableSchema,
    { failure: "Failed to load reports", revision },
  );

  const openReport = (row: AdminReportRow) => navigate(`/collectors/reports/${row.id}`);

  function closed() {
    setClosing(null);
    // The closed row leaves this view; when it was the last on the page, show the page before.
    if (data && data.rows.length === 1 && page > 0) {
      change({ page: page - 1 });
    }
    setRevision((value) => value + 1);
    reportsChanged();
  }

  return (
    <div className="list-page">
      <DataTable
        label="Reports"
        noun="reports"
        columns={columns()}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={reportName}
        onOpen={openReport}
        menu={(row) => [
          { label: "Open", onSelect: () => openReport(row) },
          ...(row.reported.handle
            ? [
                {
                  label: `Open @${row.reported.handle}`,
                  onSelect: () => navigate(`/collectors/${row.reported.id}`),
                },
              ]
            : []),
          ...(row.userJersey?.row
            ? [
                {
                  label: "Open jersey",
                  onSelect: () =>
                    navigate(`/collectors/${row.reported.id}/jerseys/${row.userJersey?.id}`),
                },
              ]
            : []),
          {
            label: "Close report…",
            disabledReason: row.status === "open" ? undefined : "This report is already closed.",
            onSelect: () => setClosing(row),
          },
        ]}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        search={{
          value: q,
          placeholder: "Search by handle or reason",
          onChange: (next) => change({ set: { q: next || null }, replace: true }),
        }}
        sort={sort}
        onSort={(next) =>
          change({ set: { sort: next?.key ?? null, direction: next?.direction ?? null } })
        }
        page={page}
        pageSize={REPORTS_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        above={
          <Segmented
            label="Report views"
            value={status}
            options={REPORT_STATUSES.map((value) => ({
              value,
              label: formatReportStatus(value),
              count: data?.views[value],
            }))}
            onChange={(next) => change({ set: { view: next === "open" ? null : next } })}
          />
        }
        filters={[
          {
            key: "reason",
            label: "Reason",
            values: (data?.facets.reason ?? []).map((facet) => ({
              value: facet.value,
              label: REASON_LABELS[facet.value],
              count: facet.count,
            })),
            selected: reasons,
            onChange: (next) => change({ set: { reason: next.join(",") || null } }),
          },
          {
            key: "from",
            label: "Filed from",
            values: (data?.facets.from ?? []).map((facet) => ({
              value: facet.value,
              label: ORIGIN_LABELS[facet.value],
              count: facet.count,
            })),
            selected: origins,
            onChange: (next) => change({ set: { from: next.join(",") || null } }),
          },
        ]}
        onClearFilters={() => change({ set: { reason: null, from: null } })}
        empty={{
          title: `No ${formatReportStatus(status).toLowerCase()} reports`,
          body: "Reports Collectors file in the app appear here.",
        }}
      />

      <CloseReportSheet report={closing} onCancel={() => setClosing(null)} onClosed={closed} />
    </div>
  );
}

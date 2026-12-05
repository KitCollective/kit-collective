import {
  ADMIN_USER_JERSEY_SORTS,
  ADMIN_USER_JERSEY_STATES,
  type AdminCollectorJerseyIndexRow,
  adminCollectorJerseyIndexSchema,
  JERSEY_VISIBILITIES,
  type JerseyVisibility,
  SORT_DIRECTIONS,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn, type SortState } from "../components/DataTable.js";
import { JerseyCell, PersonCell } from "../components/IdentityCells.js";
import { oneOf, useListAddress } from "../components/list-address.js";

/** UserJerseys per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const USER_JERSEYS_PAGE_SIZE = 25;

const VISIBILITY_LABELS: Record<JerseyVisibility, string> = {
  private: "Private",
  visible: "Visible",
  open_for_bids: "Open for bids",
};

const STATE_LABELS: Record<(typeof ADMIN_USER_JERSEY_STATES)[number], string> = {
  shown: "Shown",
  hidden: "Hidden by Staff",
};

/** A filter's chosen values from the address, comma separated; values it cannot have are dropped. */
function chosen<T extends string>(allowed: readonly T[], raw: string | null): T[] {
  return (raw ?? "")
    .split(",")
    .map((value) => oneOf(allowed, value))
    .filter((value): value is T => value !== undefined);
}

function columns(withOwner: boolean): DataTableColumn<AdminCollectorJerseyIndexRow>[] {
  const owner: DataTableColumn<AdminCollectorJerseyIndexRow> = {
    key: "owner",
    header: "Owner",
    sortKey: "owner",
    cell: (row, mark) => (
      <PersonCell
        handle={row.userHandle}
        email={row.userEmail}
        staff={row.userRole === "admin"}
        mark={mark}
      />
    ),
  };
  return [
    {
      key: "jersey",
      header: "Jersey",
      sortKey: "club",
      identity: true,
      cell: (row, mark) => (
        <JerseyCell
          clubLabel={row.clubLabel}
          seasonLabel={row.seasonLabel}
          type={row.type}
          photoPath={row.photoPath}
          mark={mark}
        />
      ),
    },
    ...(withOwner ? [owner] : []),
    {
      key: "visibility",
      header: "Visibility",
      cell: (row) => VISIBILITY_LABELS[row.visibility],
    },
    {
      key: "state",
      header: "State",
      cell: (row) =>
        row.hiddenByStaff ? <span className="status-pill">{STATE_LABELS.hidden}</span> : null,
    },
    {
      key: "added",
      header: "Added",
      sortKey: "added",
      cell: (row) => <span className="data-table-mono">{row.createdAt.slice(0, 10)}</span>,
    },
  ];
}

/**
 * Every UserJersey on the shared data table (ticket 46), or one Collector's on their page: the
 * jersey cell with its photo, the owner, Jersey visibility and Hidden by Staff, filters with counts.
 */
export function UserJerseysTable({ owner }: { owner?: string }) {
  const navigate = useNavigate();
  const { params: address, page, q, change } = useListAddress();
  const sortKey = oneOf(ADMIN_USER_JERSEY_SORTS, address.get("sort"));
  const direction = oneOf(SORT_DIRECTIONS, address.get("direction")) ?? "asc";
  const sort: SortState = sortKey ? { key: sortKey, direction } : null;
  const visibilities = chosen(JERSEY_VISIBILITIES, address.get("visibility"));
  const states = chosen(ADMIN_USER_JERSEY_STATES, address.get("state"));
  const [revision, setRevision] = useState(0);

  const query = new URLSearchParams({
    limit: String(USER_JERSEYS_PAGE_SIZE),
    offset: String(page * USER_JERSEYS_PAGE_SIZE),
  });
  if (owner) query.set("owner", owner);
  if (q) query.set("q", q);
  for (const value of visibilities) query.append("visibility", value);
  for (const value of states) query.append("state", value);
  if (sort) {
    query.set("sort", sort.key);
    query.set("direction", sort.direction);
  }
  const { data, error, loading } = useApiResource(
    `/admin/collectors/jerseys?${query}`,
    adminCollectorJerseyIndexSchema,
    { failure: "Failed to load the jerseys", revision },
  );
  const jerseyPage = (row: AdminCollectorJerseyIndexRow) =>
    `/collectors/${row.userId}/jerseys/${row.id}`;

  return (
    <DataTable
      label="Jerseys"
      noun="jerseys"
      columns={columns(!owner)}
      rows={data?.rows ?? null}
      rowKey={(row) => row.id}
      rowLabel={(row) => `${row.clubLabel || "—"} ${row.seasonLabel} ${row.type}`}
      onOpen={(row) => navigate(jerseyPage(row))}
      menu={(row) => [
        { label: "Open", onSelect: () => navigate(jerseyPage(row)) },
        ...(owner
          ? []
          : [{ label: "Open the owner", onSelect: () => navigate(`/collectors/${row.userId}`) }]),
        {
          label: "Staff actions in the audit log",
          onSelect: () => navigate(`/audit?audit_target=user_jersey&audit_target_id=${row.id}`),
        },
      ]}
      loading={loading}
      error={error}
      onRetry={() => setRevision((value) => value + 1)}
      search={{
        value: q,
        placeholder: "Search by club, season, handle or e-mail",
        onChange: (next) => change({ set: { q: next || null }, replace: true }),
      }}
      sort={sort}
      onSort={(next) =>
        change({ set: { sort: next?.key ?? null, direction: next?.direction ?? null } })
      }
      page={page}
      pageSize={USER_JERSEYS_PAGE_SIZE}
      total={data?.total ?? 0}
      totalAll={data?.totalAll ?? 0}
      onPage={(next) => change({ page: next })}
      filters={[
        {
          key: "visibility",
          label: "Visibility",
          values: (data?.facets.visibility ?? []).map((facet) => ({
            value: facet.value,
            label: VISIBILITY_LABELS[facet.value],
            count: facet.count,
          })),
          selected: visibilities,
          onChange: (next) => change({ set: { visibility: next.join(",") || null } }),
        },
        {
          key: "state",
          label: "State",
          values: (data?.facets.state ?? []).map((facet) => ({
            value: facet.value,
            label: STATE_LABELS[facet.value],
            count: facet.count,
          })),
          selected: states,
          onChange: (next) => change({ set: { state: next.join(",") || null } }),
        },
      ]}
      onClearFilters={() => change({ set: { visibility: null, state: null } })}
      empty={{
        title: "No jerseys yet",
        body: owner
          ? "This collector has not saved any jerseys yet."
          : "Jerseys appear here when collectors save them in the app.",
      }}
    />
  );
}

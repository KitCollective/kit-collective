import {
  ADMIN_COLLECTOR_PLAN_VALUES,
  ADMIN_COLLECTOR_ROLE_VALUES,
  ADMIN_COLLECTOR_SORTS,
  ADMIN_COLLECTOR_VIEWS,
  type AdminCollectorRow,
  adminCollectorListSchema,
  SORT_DIRECTIONS,
} from "@kit/api-contract";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { useApiResource } from "../api/use-api-resource.js";
import { useAuth } from "../auth/AuthProvider.js";
import { DataTable, type DataTableColumn, type SortState } from "../components/DataTable.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { Segmented } from "../components/Segmented.js";
import { Sheet } from "../components/Sheet.js";
import { useToast } from "../components/Toast.js";

/** Collectors per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const COLLECTORS_PAGE_SIZE = 25;

const VIEW_LABELS: Record<(typeof ADMIN_COLLECTOR_VIEWS)[number], string> = {
  all: "All",
  plan: "On a plan",
  suspended: "Suspended",
};

const PLAN_LABELS: Record<(typeof ADMIN_COLLECTOR_PLAN_VALUES)[number], string> = {
  comp: "Comp",
  trial: "Trial",
  iap_apple: "Apple",
  iap_google: "Google",
  none: "No plan",
};

const ROLE_LABELS: Record<(typeof ADMIN_COLLECTOR_ROLE_VALUES)[number], string> = {
  user: "Collector",
  admin: "Staff",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A filter's chosen values from the address, comma separated; values it cannot have are dropped. */
function chosen(raw: string | null, allowed: (value: string) => boolean): string[] {
  return (raw ?? "").split(",").filter((value) => value && allowed(value));
}

function initials(row: AdminCollectorRow): string {
  return row.handle.slice(0, 2).toUpperCase() || row.monogram;
}

function columns(): DataTableColumn<AdminCollectorRow>[] {
  return [
    {
      key: "collector",
      header: "Collector",
      sortKey: "email",
      identity: true,
      cell: (row, mark) => (
        <div className="identity-cell">
          <span
            className={
              row.role === "admin" ? "avatar-initials avatar-initials--staff" : "avatar-initials"
            }
            aria-hidden="true"
          >
            {initials(row)}
          </span>
          <div>
            <div className="data-table-primary">{mark(row.handle)}</div>
            <div className="data-table-meta">{mark(row.email)}</div>
          </div>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      cell: (row) => <span className="status-pill">{PLAN_LABELS[row.plan ?? "none"]}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) =>
        row.suspended ? (
          <span className="status-pill status-pill--danger">Suspended</span>
        ) : row.role === "admin" ? (
          <span className="status-pill">Staff</span>
        ) : (
          <span className="status-pill">Active</span>
        ),
    },
    {
      key: "joined",
      header: "Joined",
      sortKey: "joined",
      cell: (row) => <span className="data-table-mono">{row.createdAt.slice(0, 10)}</span>,
    },
    {
      key: "jerseys",
      header: "Jerseys",
      sortKey: "jerseys",
      numeric: true,
      cell: (row) => row.jerseyCount,
    },
  ];
}

/** Every Collector on the shared data table (ticket 43). */
export function CollectorsTable() {
  const navigate = useNavigate();
  const toast = useToast();
  const { token, user: currentUser } = useAuth();
  const { params: address, page, q, change } = useListAddress();
  const view = oneOf(ADMIN_COLLECTOR_VIEWS, address.get("view")) ?? "all";
  const sortKey = oneOf(ADMIN_COLLECTOR_SORTS, address.get("sort"));
  const direction = oneOf(SORT_DIRECTIONS, address.get("direction")) ?? "asc";
  const sort: SortState = sortKey ? { key: sortKey, direction } : null;
  const plans = chosen(address.get("plan"), (value) =>
    ADMIN_COLLECTOR_PLAN_VALUES.some((allowed) => allowed === value),
  );
  const countries = chosen(address.get("country"), (value) => value === "none" || UUID.test(value));
  const roles = chosen(address.get("role"), (value) =>
    ADMIN_COLLECTOR_ROLE_VALUES.some((allowed) => allowed === value),
  );
  const [revision, setRevision] = useState(0);
  const [revoking, setRevoking] = useState<AdminCollectorRow | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const query = new URLSearchParams({
    limit: String(COLLECTORS_PAGE_SIZE),
    offset: String(page * COLLECTORS_PAGE_SIZE),
  });
  if (q) query.set("q", q);
  if (view !== "all") query.set("view", view);
  for (const value of plans) query.append("plan", value);
  for (const value of countries) query.append("country", value);
  for (const value of roles) query.append("role", value);
  if (sort) {
    query.set("sort", sort.key);
    query.set("direction", sort.direction);
  }
  const { data, error, loading } = useApiResource(
    `/admin/collectors?${query}`,
    adminCollectorListSchema,
    { failure: "Failed to load the collectors", revision },
  );

  async function revoke() {
    if (!token || !revoking) {
      return;
    }
    setRevokeBusy(true);
    setRevokeError(null);
    try {
      await apiFetch(`/admin/collectors/${revoking.id}/sessions/revoke`, { token, method: "POST" });
      toast.show({
        message: `Sessions of @${revoking.handle} revoked.`,
        audit: { action: "sessions.revoked", targetType: "user", targetId: revoking.id },
      });
      setRevoking(null);
    } catch (failure) {
      setRevokeError(failure instanceof Error ? failure.message : "Failed to revoke sessions");
    } finally {
      setRevokeBusy(false);
    }
  }

  return (
    <div className="list-page">
      <DataTable
        label="Collectors"
        noun="collectors"
        columns={columns()}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={(row) => `@${row.handle}`}
        onOpen={(row) => navigate(`/collectors/${row.id}`)}
        menu={(row) => [
          { label: "Open", onSelect: () => navigate(`/collectors/${row.id}`) },
          {
            label: "Staff actions in the audit log",
            onSelect: () => navigate(`/audit?audit_target=user&audit_target_id=${row.id}`),
          },
          {
            label: "Revoke sessions",
            destructive: true,
            disabledReason:
              row.id === currentUser?.id ? "You cannot end your own sessions here." : undefined,
            onSelect: () => {
              setRevokeError(null);
              setRevoking(row);
            },
          },
        ]}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        search={{
          value: q,
          placeholder: "Search by e-mail or handle",
          onChange: (next) => change({ set: { q: next || null }, replace: true }),
        }}
        sort={sort}
        onSort={(next) =>
          change({ set: { sort: next?.key ?? null, direction: next?.direction ?? null } })
        }
        page={page}
        pageSize={COLLECTORS_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        above={
          <Segmented
            label="Collector views"
            value={view}
            options={ADMIN_COLLECTOR_VIEWS.map((value) => ({
              value,
              label: VIEW_LABELS[value],
              count: data?.views[value],
            }))}
            onChange={(next) => change({ set: { view: next === "all" ? null : next } })}
          />
        }
        filters={[
          {
            key: "plan",
            label: "Plan",
            values: (data?.facets.plan ?? []).map((facet) => ({
              value: facet.value,
              label: PLAN_LABELS[facet.value],
              count: facet.count,
            })),
            selected: plans,
            onChange: (next) => change({ set: { plan: next.join(",") || null } }),
          },
          {
            key: "country",
            label: "Country",
            values: (data?.facets.country ?? []).map((facet) => ({
              value: facet.value,
              label:
                facet.value === "none" ? "No country" : (facet.label ?? facet.code ?? facet.value),
              flag: facet.code,
              count: facet.count,
            })),
            selected: countries,
            onChange: (next) => change({ set: { country: next.join(",") || null } }),
          },
          {
            key: "role",
            label: "Role",
            values: (data?.facets.role ?? []).map((facet) => ({
              value: facet.value,
              label: ROLE_LABELS[facet.value],
              count: facet.count,
            })),
            selected: roles,
            onChange: (next) => change({ set: { role: next.join(",") || null } }),
          },
        ]}
        onClearFilters={() => change({ set: { plan: null, country: null, role: null } })}
        empty={{
          title:
            view === "all"
              ? "No collectors yet"
              : `No collectors ${VIEW_LABELS[view].toLowerCase()}`,
          body: "Collectors appear here when they sign up in the app.",
        }}
      />

      <Sheet
        open={revoking !== null}
        title="Revoke this collector’s sessions?"
        description={`Every device of @${revoking?.handle ?? ""} is signed out now. Nothing else changes. It is kept in the audit log.`}
        confirmLabel="Revoke sessions"
        confirming={revokeBusy}
        onClose={() => {
          if (!revokeBusy) {
            setRevoking(null);
          }
        }}
        onConfirm={() => void revoke()}
      >
        {revokeError ? <div className="banner-error">{revokeError}</div> : null}
      </Sheet>
    </div>
  );
}

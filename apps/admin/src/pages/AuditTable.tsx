import { type AdminStaffAuditRow, adminStaffAuditListSchema } from "@kit/api-contract";
import { STAFF_AUDIT_ACTIONS, STAFF_AUDIT_TARGET_TYPES } from "@kit/domain";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn } from "../components/DataTable.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import {
  auditChanges,
  auditTargetPath,
  formatAuditAction,
  formatAuditTarget,
  formatAuditTargetType,
} from "./audit-labels.js";

/** Records per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const AUDIT_PAGE_SIZE = 25;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DELETED_STAFF = "Deleted Staff";

/** A filter's chosen values from the address, comma separated; values it cannot have are dropped. */
function chosen<T extends string>(
  raw: string | null,
  known: (value: string) => T | undefined,
): T[] {
  return (raw ?? "").split(",").flatMap((value) => {
    const found = known(value);
    return found ? [found] : [];
  });
}

/**
 * A filter's values with their counts, and every chosen value even when no record has it now, so
 * its token is named in words and it can be chosen off again.
 */
function valuesOf<T extends string>(
  facets: readonly { value: T; count: number }[] | undefined,
  selected: readonly T[],
  label: (value: T) => string,
) {
  const counted = facets ?? [];
  return [
    ...counted,
    ...selected
      .filter((value) => !counted.some((facet) => facet.value === value))
      .map((value) => ({ value, count: 0 })),
  ].map((facet) => ({ value: facet.value, label: label(facet.value), count: facet.count }));
}

/** The time as written, to the minute: "2026-12-02 10:15". */
function when(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

const COLUMNS: DataTableColumn<AdminStaffAuditRow>[] = [
  {
    key: "when",
    header: "When",
    cell: (row) => <span className="data-table-mono">{when(row.at)}</span>,
  },
  {
    key: "staff",
    header: "Staff",
    cell: (row) => row.actor.email ?? DELETED_STAFF,
  },
  {
    key: "action",
    header: "Action",
    identity: true,
    cell: (row) => <span className="data-table-primary">{formatAuditAction(row.action)}</span>,
  },
  {
    key: "target",
    header: "Target",
    cell: (row) => formatAuditTarget(row.target),
  },
  {
    key: "reason",
    header: "Reason",
    cell: (row) => row.reason ?? "—",
  },
  {
    key: "changes",
    header: "Changes",
    cell: (row) => {
      const changes = auditChanges(row);
      return changes.length === 0
        ? "—"
        : changes.map(([field, before, after]) => (
            <div key={field} className="audit-change">
              {`${field}: ${before} → ${after}`}
            </div>
          ));
    },
  },
];

/** The Staff audit log on the shared data table, newest first, filtered in the address (ticket 53). */
export function AuditTable() {
  const navigate = useNavigate();
  const { params: address, page, change } = useListAddress();
  const actions = chosen(address.get("audit_action"), (value) => oneOf(STAFF_AUDIT_ACTIONS, value));
  const targetTypes = chosen(address.get("audit_target"), (value) =>
    oneOf(STAFF_AUDIT_TARGET_TYPES, value),
  );
  const actors = chosen(address.get("audit_actor"), (value) =>
    UUID.test(value) ? value : undefined,
  );
  // One target, from a toast's "View in audit log" (ticket 42) or a row's menu.
  const targetParam = address.get("audit_target_id");
  const targetId = targetParam && UUID.test(targetParam) ? targetParam : null;
  const [revision, setRevision] = useState(0);

  const query = new URLSearchParams({
    limit: String(AUDIT_PAGE_SIZE),
    offset: String(page * AUDIT_PAGE_SIZE),
  });
  for (const value of actions) query.append("action", value);
  for (const value of targetTypes) query.append("targetType", value);
  for (const value of actors) query.append("actorId", value);
  if (targetId) query.set("targetId", targetId);
  const { data, error, loading } = useApiResource(
    `/admin/audit?${query}`,
    adminStaffAuditListSchema,
    { failure: "Failed to load the audit log", revision },
  );

  const oneTarget = data?.rows.find((row) => row.target.id === targetId)?.target;

  return (
    <div className="list-page">
      <DataTable
        label="Audit log"
        noun="records"
        columns={COLUMNS}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={(row) => formatAuditAction(row.action)}
        onOpen={(row) => {
          const path = auditTargetPath(row.target);
          if (path) {
            navigate(path);
          }
        }}
        menu={(row) => {
          const path = auditTargetPath(row.target);
          const target = row.target.id;
          return [
            {
              label: "Open the target",
              disabledReason: path ? undefined : "This target has no page in Admin.",
              onSelect: () => {
                if (path) {
                  navigate(path);
                }
              },
            },
            {
              label: "Actions by the same Staff member",
              onSelect: () => change({ set: { audit_actor: row.actor.id } }),
            },
            {
              label: "Actions on the same target",
              disabledReason: target ? undefined : "This record names no single target.",
              onSelect: () => change({ set: { audit_target_id: target } }),
            },
          ];
        }}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        sort={null}
        onSort={() => {}}
        page={page}
        pageSize={AUDIT_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        filters={[
          {
            key: "action",
            label: "Action",
            values: valuesOf(data?.facets.action, actions, formatAuditAction),
            selected: actions,
            onChange: (next) => change({ set: { audit_action: next.join(",") || null } }),
          },
          {
            key: "target",
            label: "Target",
            values: valuesOf(data?.facets.targetType, targetTypes, formatAuditTargetType),
            selected: targetTypes,
            onChange: (next) => change({ set: { audit_target: next.join(",") || null } }),
          },
          {
            key: "staff",
            label: "Staff",
            values: valuesOf(data?.facets.actor, actors, (value) => {
              const facet = data?.facets.actor.find((entry) => entry.value === value);
              // Chosen, with no record under the other filters: the API names no e-mail for it.
              return facet ? (facet.email ?? DELETED_STAFF) : "This Staff member";
            }),
            selected: actors,
            onChange: (next) => change({ set: { audit_actor: next.join(",") || null } }),
          },
          // Only while one target is chosen: its count is the records under the other filters.
          ...(targetId
            ? [
                {
                  key: "one-target",
                  label: "One target",
                  values: [
                    {
                      value: targetId,
                      label: oneTarget ? formatAuditTarget(oneTarget) : "This target",
                      count: data?.total ?? 0,
                    },
                  ],
                  selected: [targetId],
                  onChange: (next: string[]) =>
                    change({ set: { audit_target_id: next.includes(targetId) ? targetId : null } }),
                },
              ]
            : []),
        ]}
        onClearFilters={() =>
          change({
            set: {
              audit_action: null,
              audit_target: null,
              audit_actor: null,
              audit_target_id: null,
            },
          })
        }
        empty={{
          title: "No Staff actions yet",
          body: "What Staff change in Admin will appear here, newest first.",
        }}
      />
    </div>
  );
}

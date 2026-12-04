import { type AdminStaffAuditRow, adminStaffAuditListSchema } from "@kit/api-contract";
import { STAFF_AUDIT_ACTIONS, STAFF_AUDIT_TARGET_TYPES } from "@kit/domain";
import { Fragment, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import {
  auditChanges,
  auditTargetPath,
  formatAuditAction,
  formatAuditTarget,
  formatAuditTargetType,
} from "./audit-labels.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = 6;

/** The Staff audit log on User Data: newest first, filtered in the address. */
export function AuditTable() {
  const navigate = useNavigate();
  const { params: address, page, change } = useListAddress();
  const action = oneOf(STAFF_AUDIT_ACTIONS, address.get("audit_action"));
  const targetType = oneOf(STAFF_AUDIT_TARGET_TYPES, address.get("audit_target"));
  const actorParam = address.get("audit_actor");
  const actorId = actorParam && UUID.test(actorParam) ? actorParam : null;
  const actorLabel = address.get("audit_actor_label");
  // One target, from a toast's "View in audit log" (ticket 42).
  const targetParam = address.get("audit_target_id");
  const targetId = targetParam && UUID.test(targetParam) ? targetParam : null;
  const [opened, setOpened] = useState<string | null>(null);

  const query = pageParams(page);
  if (action) query.set("action", action);
  if (targetType) query.set("targetType", targetType);
  if (actorId) query.set("actorId", actorId);
  if (targetId) query.set("targetId", targetId);
  const { data, error, loading } = useApiResource(
    `/admin/audit?${query}`,
    adminStaffAuditListSchema,
    { failure: "Failed to load the audit log" },
  );

  function filter(set: Record<string, string | null>) {
    change({ set });
    setOpened(null);
  }

  function openTarget(row: AdminStaffAuditRow) {
    const path = auditTargetPath(row.target);
    if (path) {
      navigate(path);
    }
  }

  return (
    <>
      <div className="toolbar audit-filters">
        <div className="field season-field">
          <label htmlFor="audit-action">Action</label>
          <select
            id="audit-action"
            value={action ?? ""}
            onChange={(event) => filter({ audit_action: event.target.value || null })}
          >
            <option value="">All actions</option>
            {STAFF_AUDIT_ACTIONS.map((value) => (
              <option key={value} value={value}>
                {formatAuditAction(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="field season-field">
          <label htmlFor="audit-target">Target</label>
          <select
            id="audit-target"
            value={targetType ?? ""}
            onChange={(event) => filter({ audit_target: event.target.value || null })}
          >
            <option value="">All targets</option>
            {STAFF_AUDIT_TARGET_TYPES.map((value) => (
              <option key={value} value={value}>
                {formatAuditTargetType(value)}
              </option>
            ))}
          </select>
        </div>
        {actorId ? (
          <button
            type="button"
            className="chip"
            aria-pressed={true}
            aria-label={`Clear actor ${actorLabel ?? actorId}`}
            onClick={() => filter({ audit_actor: null, audit_actor_label: null })}
          >
            {`By ${actorLabel ?? actorId} ×`}
          </button>
        ) : null}
        {targetId ? (
          <button
            type="button"
            className="chip"
            aria-pressed={true}
            aria-label="Clear the one target"
            onClick={() => filter({ audit_target_id: null })}
          >
            One target ×
          </button>
        ) : null}
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Reason</th>
              <th scope="col" aria-label="Details" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading the audit log…</div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Could not be loaded.</div>
                </td>
              </tr>
            ) : !data || data.rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">
                    <h2>No Staff actions yet</h2>
                    <p>What Staff change in Admin will appear here, newest first.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => {
                const path = auditTargetPath(row.target);
                const open = opened === row.id;
                const changes = auditChanges(row);
                const actionLabel = formatAuditAction(row.action);
                return (
                  <Fragment key={row.id}>
                    <tr
                      className="audit-row"
                      tabIndex={path ? 0 : -1}
                      onClick={() => openTarget(row)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && event.key === "Enter") {
                          openTarget(row);
                        }
                      }}
                    >
                      <td className="data-table-meta">{formatAuthDateTime(row.at)}</td>
                      <td>
                        {row.actor.email ? (
                          <button
                            type="button"
                            className="btn btn-tertiary audit-actor"
                            aria-label={`Show actions by ${row.actor.email}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              filter({
                                audit_actor: row.actor.id,
                                audit_actor_label: row.actor.email,
                              });
                            }}
                          >
                            {row.actor.email}
                          </button>
                        ) : (
                          "Deleted Staff"
                        )}
                      </td>
                      <td className="data-table-primary">{actionLabel}</td>
                      <td>{formatAuditTarget(row.target)}</td>
                      <td>{row.reason ?? "—"}</td>
                      <td className="data-table-row-actions">
                        {changes.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-tertiary"
                            aria-expanded={open}
                            aria-label={`Details for ${actionLabel}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpened(open ? null : row.id);
                            }}
                          >
                            Details
                          </button>
                        ) : null}
                      </td>
                    </tr>
                    {open ? (
                      <tr className="audit-details-row">
                        <td colSpan={COLUMNS}>
                          <table className="data-table audit-details">
                            <thead>
                              <tr>
                                <th scope="col">Field</th>
                                <th scope="col">Before</th>
                                <th scope="col">After</th>
                              </tr>
                            </thead>
                            <tbody>
                              {changes.map(([field, before, after]) => (
                                <tr key={field}>
                                  <td>{field}</td>
                                  <td className="data-table-mono">{before}</td>
                                  <td className="data-table-mono">{after}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="records"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />
    </>
  );
}

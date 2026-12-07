import { adminStaffAuditListSchema } from "@kit/api-contract";
import { useState } from "react";
import { useApiResource } from "../api/use-api-resource.js";
import { PAGE_SIZE, pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuditAction } from "./audit-labels.js";
import { formatAuthDateTime } from "./auth-event-labels.js";

type CollectorStaffActionsProps = {
  userId: string;
  /** A change on the page reads the list again. */
  revision: number;
};

/**
 * What Staff did to this Collector, from the audit log. Its own page count, so it does not move
 * the jerseys' page in the address. A read that fails says so here and nowhere else.
 */
export function CollectorStaffActions({ userId, revision }: CollectorStaffActionsProps) {
  const [page, setPage] = useState(0);
  const query = pageParams(page);
  query.set("targetType", "user");
  query.set("targetId", userId);
  const { data, loading } = useApiResource(`/admin/audit?${query}`, adminStaffAuditListSchema, {
    failure: "Failed to load Staff actions",
    revision,
  });

  return (
    <section className="record-section">
      <h3 className="record-section-title">Staff actions</h3>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">Reason</th>
            </tr>
          </thead>
          <tbody>
            {!data ? (
              <tr>
                <td colSpan={4}>
                  <div className="empty-state data-table-empty">
                    {loading ? "Loading Staff actions…" : "Could not be loaded."}
                  </div>
                </td>
              </tr>
            ) : data.rows.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <div className="empty-state data-table-empty">
                    <h2>No Staff actions</h2>
                    <p>Nothing Staff changed for this collector is recorded.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => (
                <tr key={row.id}>
                  <td className="data-table-meta">{formatAuthDateTime(row.at)}</td>
                  <td>{row.actor.email ?? "Deleted Staff"}</td>
                  <td className="data-table-primary">{formatAuditAction(row.action)}</td>
                  <td>{row.reason ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {page > 0 || (data && data.total > PAGE_SIZE) ? (
        <TablePagination
          label="Staff actions"
          page={page}
          list={data}
          loading={loading}
          onPage={setPage}
        />
      ) : null}
    </section>
  );
}

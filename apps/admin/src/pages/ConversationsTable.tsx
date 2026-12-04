import { adminConversationListSchema } from "@kit/api-contract";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { pageParams, TablePagination } from "../components/TablePagination.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import { bidLabel, conversationJerseyLabel, conversationPairName } from "./conversation-labels.js";

const COLUMNS = 6;
const REPORTED_VIEWS = ["true", "false"] as const;

/** Conversations as Staff finds them: who, about which jersey, the latest Bid; never the text. */
export function ConversationsTable() {
  const navigate = useNavigate();
  const { params: address, page, q, change } = useListAddress();
  const reported = oneOf(REPORTED_VIEWS, address.get("reported"));

  const query = pageParams(page);
  if (q) {
    query.set("q", q);
  }
  if (reported) {
    query.set("reported", reported);
  }
  const { data, error, loading } = useApiResource(
    `/admin/conversations?${query}`,
    adminConversationListSchema,
    { failure: "Failed to load conversations" },
  );

  return (
    <>
      <div className="toolbar audit-filters">
        <div className="field season-field">
          <label htmlFor="conversation-reported">Reported</label>
          <select
            id="conversation-reported"
            value={reported ?? ""}
            onChange={(event) => change({ set: { reported: event.target.value || null } })}
          >
            <option value="">All conversations</option>
            <option value="true">Reported</option>
            <option value="false">Not reported</option>
          </select>
        </div>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Last activity</th>
              <th scope="col">Collectors</th>
              <th scope="col">Jersey</th>
              <th scope="col">Latest bid</th>
              <th scope="col">Messages</th>
              <th scope="col">Reported</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={COLUMNS}>
                  <div className="empty-state data-table-empty">Loading conversations…</div>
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
                    <h2>No conversations</h2>
                    <p>
                      {q || reported
                        ? "No conversation matches this search."
                        : "Conversations between collectors appear here, newest activity first."}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              data.rows.map((row) => {
                const open = () => navigate(`/collectors/conversations/${row.id}`);
                return (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    aria-label={`Open conversation between ${conversationPairName(row.collectors)}`}
                    onClick={open}
                    onKeyDown={(event) => {
                      if (event.target === event.currentTarget && event.key === "Enter") {
                        open();
                      }
                    }}
                  >
                    <td className="data-table-meta">{formatAuthDateTime(row.lastActivityAt)}</td>
                    <td className="data-table-primary">{conversationPairName(row.collectors)}</td>
                    <td>{row.userJersey ? conversationJerseyLabel(row.userJersey) : "—"}</td>
                    <td className="data-table-mono">
                      {row.latestBid ? bidLabel(row.latestBid) : "—"}
                    </td>
                    <td className="data-table-mono">{row.messageCount}</td>
                    <td>{row.reported ? "Reported" : "—"}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        label="conversations"
        page={page}
        list={data}
        loading={loading}
        onPage={(next) => change({ page: next })}
      />
    </>
  );
}

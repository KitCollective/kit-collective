import { adminConversationDrillSchema } from "@kit/api-contract";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { BackLink } from "../components/BackLink.js";
import { OpenMessages } from "../components/OpenMessages.js";
import { formatAuthDateTime } from "./auth-event-labels.js";
import {
  bidSenderName,
  conversationCollectorName,
  conversationJerseyLabel,
  conversationPairName,
  formatBidStatus,
} from "./conversation-labels.js";
import { formatReportStatus } from "./report-labels.js";

/** One Conversation for Staff: the Collectors, the Bids and the reports. The messages stay closed. */
export function ConversationDrillPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { data, error, loading } = useApiResource(
    conversationId ? `/admin/conversations/${conversationId}` : null,
    adminConversationDrillSchema,
    { failure: "Failed to load the conversation" },
  );

  return (
    <div className="drill-page">
      <div className="drill-header">
        <BackLink to="/collectors?table=conversations" />
        <h2>
          {data ? `Conversation between ${conversationPairName(data.collectors)}` : "Conversation"}
        </h2>
      </div>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading conversation…</p> : null}

      {data ? (
        <>
          <section className="summary-panel">
            <dl className="stats-row">
              {data.collectors.map((collector) => (
                <div key={collector.id}>
                  <dt>Collector</dt>
                  <dd className="type-mono">
                    <button
                      type="button"
                      className="btn btn-tertiary"
                      aria-label={`Open collector ${conversationCollectorName(collector)}`}
                      onClick={() => navigate(`/collectors/${collector.id}`)}
                    >
                      {conversationCollectorName(collector)}
                    </button>
                  </dd>
                </div>
              ))}
              <div>
                <dt>Started</dt>
                <dd className="type-mono">{formatAuthDateTime(data.createdAt)}</dd>
              </div>
              <div>
                <dt>Last activity</dt>
                <dd className="type-mono">{formatAuthDateTime(data.lastActivityAt)}</dd>
              </div>
            </dl>
          </section>

          <section className="section-block section-block--compact" aria-label="Messages">
            <h3 className="section-title">Messages</h3>
            <p className="type-body">
              {`${data.messageCount} ${data.messageCount === 1 ? "message" : "messages"}, closed.`}
            </p>
            {data.reports.length > 0 ? (
              <OpenMessages
                conversationId={data.id}
                names={
                  new Map(
                    data.collectors.map((collector) => [
                      collector.id,
                      conversationCollectorName(collector),
                    ]),
                  )
                }
              />
            ) : (
              <p className="type-caption">
                No report names this conversation, so its messages cannot be opened.
              </p>
            )}
          </section>

          <section className="section-block">
            <h3 className="section-title">Bids</h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Sent</th>
                    <th scope="col">By</th>
                    <th scope="col">Jersey</th>
                    <th scope="col">Amount</th>
                    <th scope="col">State</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bids.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty-state data-table-empty">
                          <h2>No bids</h2>
                          <p>Neither collector has sent a bid in this conversation.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data.bids.map((bid) => (
                      <tr key={bid.id}>
                        <td className="data-table-meta">{formatAuthDateTime(bid.createdAt)}</td>
                        <td>{bidSenderName(bid, data.collectors)}</td>
                        <td>
                          {bid.userJersey.id && bid.userJersey.ownerId ? (
                            <button
                              type="button"
                              className="btn btn-tertiary"
                              aria-label={`Open jersey ${conversationJerseyLabel(bid.userJersey)}`}
                              onClick={() =>
                                navigate(
                                  `/collectors/${bid.userJersey.ownerId}/jerseys/${bid.userJersey.id}`,
                                )
                              }
                            >
                              {conversationJerseyLabel(bid.userJersey)}
                            </button>
                          ) : (
                            `${conversationJerseyLabel(bid.userJersey)} (removed)`
                          )}
                        </td>
                        <td className="data-table-mono">{`${bid.amountDkk} kr`}</td>
                        <td>{formatBidStatus(bid.status)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="section-block">
            <h3 className="section-title">Reports from this conversation</h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Filed</th>
                    <th scope="col">Reporter</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reports.length === 0 ? (
                    <tr>
                      <td colSpan={3}>
                        <div className="empty-state data-table-empty">
                          <h2>Not reported</h2>
                          <p>No collector has reported this conversation.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data.reports.map((report) => {
                      const open = () => navigate(`/collectors/reports/${report.id}`);
                      const reporter = report.reporterHandle
                        ? `@${report.reporterHandle}`
                        : "Deleted collector";
                      return (
                        <tr
                          key={report.id}
                          tabIndex={0}
                          aria-label={`Open report from ${reporter}`}
                          onClick={open}
                          onKeyDown={(event) => {
                            if (event.target === event.currentTarget && event.key === "Enter") {
                              open();
                            }
                          }}
                        >
                          <td className="data-table-meta">
                            {formatAuthDateTime(report.createdAt)}
                          </td>
                          <td>{reporter}</td>
                          <td>{formatReportStatus(report.status)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

import { type AdminConversationBid, adminConversationDrillSchema } from "@kit/api-contract";
import { useNavigate, useParams } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { JerseyCell } from "../components/IdentityCells.js";
import { OpenMessages } from "../components/OpenMessages.js";
import { RecordPage } from "../components/RecordPage.js";
import {
  bidSenderName,
  conversationCollectorName,
  conversationJerseyLabel,
  conversationPairName,
  formatBidStatus,
} from "./conversation-labels.js";
import { formatReportStatus, isoMinute } from "./report-labels.js";

function bidJersey(bid: AdminConversationBid) {
  return (
    <JerseyCell
      clubLabel={bid.userJersey.clubLabel}
      seasonLabel={bid.userJersey.seasonLabel}
      type={bid.userJersey.type}
      photoPath={bid.userJersey.photoPath ?? undefined}
    />
  );
}

/**
 * One Conversation on the record layout (ticket 45): who talks in the header, the closed messages
 * and the Bids in the main column, the Collectors, dates and reports in the rail. The messages open
 * only for a reported Conversation, behind a reason (ADR-0075).
 */
export function ConversationDrillPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { data, error, loading } = useApiResource(
    conversationId ? `/admin/conversations/${conversationId}` : null,
    adminConversationDrillSchema,
    { failure: "Failed to load the conversation" },
  );
  const reported = (data?.reports.length ?? 0) > 0;

  return (
    <RecordPage
      back="/conversations"
      noun="Conversation"
      title={data ? `Conversation between ${conversationPairName(data.collectors)}` : null}
      state={
        data ? (
          <span className={reported ? "status-pill status-pill--warning" : "status-pill"}>
            {reported ? "Reported" : "Not reported"}
          </span>
        ) : null
      }
      details={
        data
          ? [
              {
                label: "Collectors",
                value: (
                  <ul className="record-list">
                    {data.collectors.map((collector) => (
                      <li key={collector.id}>
                        <button
                          type="button"
                          className="btn btn-tertiary"
                          aria-label={`Open collector ${conversationCollectorName(collector)}`}
                          onClick={() => navigate(`/collectors/${collector.id}`)}
                        >
                          {conversationCollectorName(collector)}
                        </button>
                      </li>
                    ))}
                  </ul>
                ),
              },
              {
                label: "Started",
                value: <span className="type-mono">{isoMinute(data.createdAt)}</span>,
              },
              {
                label: "Last activity",
                value: <span className="type-mono">{isoMinute(data.lastActivityAt)}</span>,
              },
              { label: "Messages", value: <span className="type-mono">{data.messageCount}</span> },
              {
                label: "Reports",
                value:
                  data.reports.length === 0 ? (
                    "None"
                  ) : (
                    <ol className="record-list">
                      {data.reports.map((report) => {
                        const reporter = report.reporterHandle
                          ? `@${report.reporterHandle}`
                          : "Deleted collector";
                        return (
                          <li key={report.id}>
                            <button
                              type="button"
                              className="btn btn-tertiary"
                              aria-label={`Open report from ${reporter}`}
                              onClick={() => navigate(`/collectors/reports/${report.id}`)}
                            >
                              {`${report.createdAt.slice(0, 10)} · ${formatReportStatus(report.status)} · ${reporter}`}
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  ),
              },
            ]
          : []
      }
      error={error}
      loading={loading}
    >
      {data ? (
        <>
          <section className="record-section" aria-label="Messages">
            <h3 className="record-section-title">Messages</h3>
            <p className="type-body-dense">
              {`${data.messageCount} ${data.messageCount === 1 ? "message" : "messages"}, closed.`}
            </p>
            {reported ? (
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

          <section className="record-section" aria-label="Bids">
            <h3 className="record-section-title">Bids</h3>
            {data.bids.length === 0 ? (
              <p className="type-body-dense">
                Neither collector has sent a bid in this conversation.
              </p>
            ) : (
              <ul className="record-list">
                {data.bids.map((bid) => {
                  const { id: jerseyId, ownerId } = bid.userJersey;
                  return (
                    <li key={bid.id} className="conversation-bid-row">
                      {jerseyId && ownerId ? (
                        <button
                          type="button"
                          className="record-row-button"
                          aria-label={`Open jersey ${conversationJerseyLabel(bid.userJersey)}`}
                          onClick={() => navigate(`/collectors/${ownerId}/jerseys/${jerseyId}`)}
                        >
                          {bidJersey(bid)}
                        </button>
                      ) : (
                        <div className="conversation-bid-gone">
                          {bidJersey(bid)}
                          <span className="type-caption">(removed)</span>
                        </div>
                      )}
                      <span className="conversation-bid">
                        <span className="type-mono">{`${bid.amountDkk} kr`}</span>
                        <span className="status-pill">{formatBidStatus(bid.status)}</span>
                      </span>
                      <span className="type-caption">
                        {`${bidSenderName(bid, data.collectors)} · ${isoMinute(bid.createdAt)}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </RecordPage>
  );
}

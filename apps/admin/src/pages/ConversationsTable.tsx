import {
  ADMIN_CONVERSATION_SORTS,
  type AdminConversationRow,
  adminConversationListSchema,
  SORT_DIRECTIONS,
} from "@kit/api-contract";
import { Fragment, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApiResource } from "../api/use-api-resource.js";
import { DataTable, type DataTableColumn, type SortState } from "../components/DataTable.js";
import { JerseyCell } from "../components/IdentityCells.js";
import { oneOf, useListAddress } from "../components/list-address.js";
import { MissingJerseyCell } from "../components/MissingJerseyCell.js";
import { Segmented } from "../components/Segmented.js";
import {
  conversationCollectorName,
  conversationPairName,
  formatBidStatus,
} from "./conversation-labels.js";

/** Conversations per page on the shared data table (docs/design-system.md, Revision 2026-12-04). */
export const CONVERSATIONS_PAGE_SIZE = 25;

const VIEWS = ["all", "reported", "unreported"] as const;

const VIEW_LABELS: Record<(typeof VIEWS)[number], string> = {
  all: "All",
  reported: "Reported",
  unreported: "Not reported",
};

/** The API's `reported` for each view. */
const REPORTED_PARAM: Record<(typeof VIEWS)[number], string | null> = {
  all: null,
  reported: "true",
  unreported: "false",
};

function columns(): DataTableColumn<AdminConversationRow>[] {
  return [
    {
      key: "jersey",
      header: "Jersey",
      identity: true,
      cell: (row) =>
        row.userJersey ? (
          <JerseyCell
            clubLabel={row.userJersey.clubLabel}
            seasonLabel={row.userJersey.seasonLabel}
            type={row.userJersey.type}
            photoPath={row.userJersey.photoPath ?? undefined}
          />
        ) : (
          <MissingJerseyCell label="No jersey" />
        ),
    },
    {
      key: "collectors",
      header: "Collectors",
      cell: (row, mark) =>
        row.collectors.map((collector, index) => (
          <Fragment key={collector.id}>
            {index > 0 ? " and " : null}
            {mark(conversationCollectorName(collector))}
          </Fragment>
        )),
    },
    {
      key: "bid",
      header: "Latest bid",
      cell: (row) =>
        row.latestBid ? (
          <span className="conversation-bid">
            <span className="data-table-mono">{`${row.latestBid.amountDkk} kr`}</span>
            <span className="status-pill">{formatBidStatus(row.latestBid.status)}</span>
          </span>
        ) : (
          "—"
        ),
    },
    {
      key: "messages",
      header: "Messages",
      sortKey: "messages",
      numeric: true,
      cell: (row) => row.messageCount,
    },
    {
      key: "reported",
      header: "Reported",
      cell: (row) =>
        row.reported ? <span className="status-pill status-pill--warning">Reported</span> : "—",
    },
    {
      key: "activity",
      header: "Last activity",
      sortKey: "activity",
      cell: (row) => <span className="data-table-mono">{row.lastActivityAt.slice(0, 10)}</span>,
    },
  ];
}

/**
 * Conversations on the shared data table (ticket 45): who talks about which jersey, the latest Bid
 * and whether it was reported. Never the messages (ADR-0075).
 */
export function ConversationsTable() {
  const navigate = useNavigate();
  const { params: address, page, q, change } = useListAddress();
  const view = oneOf(VIEWS, address.get("view")) ?? "all";
  const sortKey = oneOf(ADMIN_CONVERSATION_SORTS, address.get("sort"));
  const direction = oneOf(SORT_DIRECTIONS, address.get("direction")) ?? "asc";
  const sort: SortState = sortKey ? { key: sortKey, direction } : null;
  const [revision, setRevision] = useState(0);

  const query = new URLSearchParams({
    limit: String(CONVERSATIONS_PAGE_SIZE),
    offset: String(page * CONVERSATIONS_PAGE_SIZE),
  });
  if (q) query.set("q", q);
  const reported = REPORTED_PARAM[view];
  if (reported) query.set("reported", reported);
  if (sort) {
    query.set("sort", sort.key);
    query.set("direction", sort.direction);
  }
  const { data, error, loading } = useApiResource(
    `/admin/conversations?${query}`,
    adminConversationListSchema,
    { failure: "Failed to load conversations", revision },
  );

  const openConversation = (row: AdminConversationRow) =>
    navigate(`/collectors/conversations/${row.id}`);

  return (
    <div className="list-page">
      <DataTable
        label="Conversations"
        noun="conversations"
        columns={columns()}
        rows={data?.rows ?? null}
        rowKey={(row) => row.id}
        rowLabel={(row) => `Conversation between ${conversationPairName(row.collectors)}`}
        onOpen={openConversation}
        menu={(row) => [
          { label: "Open", onSelect: () => openConversation(row) },
          ...row.collectors.map((collector) => ({
            label: `Open ${conversationCollectorName(collector)}`,
            onSelect: () => navigate(`/collectors/${collector.id}`),
          })),
        ]}
        loading={loading}
        error={error}
        onRetry={() => setRevision((value) => value + 1)}
        search={{
          value: q,
          placeholder: "Search by handle",
          onChange: (next) => change({ set: { q: next || null }, replace: true }),
        }}
        sort={sort}
        onSort={(next) =>
          change({ set: { sort: next?.key ?? null, direction: next?.direction ?? null } })
        }
        page={page}
        pageSize={CONVERSATIONS_PAGE_SIZE}
        total={data?.total ?? 0}
        totalAll={data?.totalAll ?? 0}
        onPage={(next) => change({ page: next })}
        above={
          <Segmented
            label="Conversation views"
            value={view}
            options={VIEWS.map((value) => ({
              value,
              label: VIEW_LABELS[value],
              count: data?.views[value],
            }))}
            onChange={(next) => change({ set: { view: next === "all" ? null : next } })}
          />
        }
        empty={{
          title:
            view === "all"
              ? "No conversations"
              : `No ${VIEW_LABELS[view].toLowerCase()} conversations`,
          body: "Conversations between collectors appear here once one of them writes.",
        }}
      />
    </div>
  );
}

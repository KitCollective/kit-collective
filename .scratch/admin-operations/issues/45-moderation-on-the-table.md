# 45 · Reports and Conversations run on the new table and record pages

Status: draft
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/moderation/**
Stories: 89 to 93 for Reports and Conversations

## What to build
Move Reports and Conversations onto the data table, and their pages onto the record layout (header with id, state and decisions, main column, right rail of details).

## Acceptance criteria
- [ ] Reports: a Segmented control by state with counts; rows lead with the reported photo (jersey identity cell) or the Collector (person cell), then what the reporter wrote in one line and how long it has been open; filters with counts on reason.
- [ ] A report page: the decisions in its header, reversible first; the reporter's words and the photo large in the main column; the reported Collector, the report's facts and earlier reports in the rail.
- [ ] Conversations: a table of who talks about which jersey, the latest bid and whether it was reported; no message text. Only a reported Conversation's page offers Open messages (ADR-0075).
- [ ] Search and sort on both lists come from the API.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/reports` and `/v1/admin/conversations` over HTTP; Admin behaviour tests against a fake API.

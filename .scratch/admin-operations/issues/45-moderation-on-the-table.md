# 45 · Reports and Conversations run on the new table and record pages

Status: built
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/moderation/**, apps/api/src/collection/conversation-staff-read.ts
Stories: 89 to 93 for Reports and Conversations

## What to build
Move Reports and Conversations onto the data table, and their pages onto the record layout (header with id, state and decisions, main column, right rail of details).

## Acceptance criteria
- [x] Reports: a Segmented control by state with counts; rows lead with the reported photo (jersey identity cell) or the Collector (person cell), then what the reporter wrote in one line and how long it has been open; filters with counts on reason.
- [x] A report page: the decisions in its header, reversible first; the reporter's words and the photo large in the main column; the reported Collector, the report's facts and earlier reports in the rail. *(The photo is the identity cell until the 3:4 photo card is locked; see Gaps.)*
- [x] Conversations: a table of who talks about which jersey, the latest bid and whether it was reported; no message text. Only a reported Conversation's page offers Open messages (ADR-0075).
- [x] Search and sort on both lists come from the API.
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/reports` and `/v1/admin/conversations` over HTTP; Admin behaviour tests against a fake API.

## State 2026-12-05

API: `/v1/admin/reports` answers the data table: `views` (open, actioned, dismissed) under the search and filters, `facets` for reason and where it was filed from (each counted without its own filter, inside the view), `total` for the view and `totalAll` over every report. It takes `q` (either Collector's handle or the reason), `reason` and `from` (repeated or several values: `written`/`none`, `profile`/`jersey`/`conversation`) and `sort=open_for` with a direction: how long a report has been open, a closed one until it closed. Without a sort the queue stays newest first. `/v1/admin/conversations` answers `views` (all, reported, unreported) under the search, `totalAll`, and `sort=messages|activity` with a direction; each Conversation's and Bid's jersey carries its first photo (`photoPath`). The Conversations list's query lives in `apps/api/src/collection/conversation-staff-read.ts`, so the write-scope above names that one file besides the ticket's own globs.

Admin: `/reports` and `/conversations` are the shared data table, 25 a page. Reports: a Segmented control by status with counts; a row leads with the reported jersey (the jersey identity cell with its photo) or the reported Collector (the person cell), then the reporter's words in one line, the reporter, where it was filed from and "Open for" (sortable, from the API); Reason and Filed from are filters with counts; the row menu opens the report, the reported Collector and the jersey, and closes an open report (Close report sheet; the page goes back one when its last row closes, and the rail's count is read again). Conversations: a Segmented control (All, Reported, Not reported) with counts; jersey with photo, both Collectors, the latest Bid's amount and state, message count (sortable), Reported and Last activity (sortable); never message text. Search, sort, views and filters live in the address.

Record pages, on `RecordPage` (from 47):
- Report: the header names the reported Collector and the status; its decisions are on the right, reversible first: Suspend (plain; Lift when suspended) then Close report (primary, only while open). The main column holds what the reporter wrote, the reported jersey, the reported Conversation's messages behind Open messages, and the jerseys other Collectors can see. The rail holds the reported Collector (place, about, suspension), Filed, Open for, the reporter, Filed from, how it was closed, and earlier reports about the same Collector.
- Conversation: the header names the two Collectors and whether it was reported. The main column holds "n messages, closed." with Open messages only when a report names it (a reason, then the audit log, ADR-0075), and the Bids with jersey, amount, state, sender and time. The rail holds the Collectors, Started, Last activity, Messages and its reports, each a link.

Shared pieces: `IdentityCells.tsx` (PersonCell, JerseyCell) is ticket 46's file copied byte for byte, so the two branches merge cleanly; `.jersey-thumb` repeats 46's CSS in the Ticket 45 block until both have landed. `MissingJerseyCell` is new. `SuspendCollector` takes `inHeader` (only the button, for a record header). CSS is appended under "Ticket 45" in `admin.css`, including three fixes to the shared record layout found in the browser: header buttons keep the width of their words (`.btn-primary` is `width: 100%` for forms, which pushed Close report over Suspend), rail values are `type.body-dense` (they were 16 px), and a link in the rail lines up under its label.

Gaps (flagged, not invented):
- The report page shows the reported jersey as its identity cell (36 × 48 photo), not large. "The photo large in the main column" needs the record-page photo card in 3:4, which the lock lists as not yet locked (Admin 2.0, Not covered). Lock the card in a Gap, then swap the cell.
- Reports carry free text, not a reason code, so the Reason filter is Written or No reason. Filed from (Profile, Jersey, Conversation) is the second filter. A coded reason needs the app to ask for one first.
- Close report is the primary, not red: the lock's red is for a destructive action, and closing a report changes only the queue. Suspend is the plain, reversible one, first.
- After Open messages, the line above them still says "n messages, closed."; the open state lives in `OpenMessages`, which the page cannot read. Small copy follow-up.
- The Staff action timeline on a record page is not locked (Admin 2.0, Not covered), so neither page has one; earlier reports stand in the rail instead.

Tests: API `admin-reports.test.ts` (views, facets without their own filter, search, filters, sort, totals) and `admin-conversations.test.ts` (views, totals, sort, photo path), `report-names-jersey.test.ts` adjusted; Admin `reports-table.test.tsx`, `report-drill.test.tsx` and `conversations.test.tsx` rewritten for the table and the record layout, `admin-shell.test.tsx`'s fake answers the table's shape. Admin suite 502 green; the three API files 60 green.

Mutation runs: Admin 56 mutations over both tables, both pages and the labels, 48 caught first; the rest closed by tests for the page offset on both lists, going back a page after closing the last row, the rail count after a close, two reasons in the address, an empty view's title, "1 message" and "Showing 1 of 12 jerseys". API 26 over the reports query, the controller's repeated filters and the Conversations list, 24 caught first; the two survivors (a view's `total`) closed by asserting a view whose count differs from the others.

Checked in the browser on a local demo database (seeded reports in each status, three Conversations with Bids): both lists with counts, the Reason filter, the report page's header and rail, the Conversation page, and Open messages with a reason landing in the audit log; no console errors from the pages (the only ones came from the demo API before its CORS origin was set).

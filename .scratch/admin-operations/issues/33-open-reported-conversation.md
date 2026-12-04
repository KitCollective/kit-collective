# 33 · Staff can read a reported Conversation, with a reason

Status: merged on development 2026-12-04
Blocked by: 32, ADR-0075 accepted
write-scope: docs/adr/0075-staff-read-only-reported-conversations.md, CONTEXT.md, packages/domain/src/**, packages/api-contract/src/admin/**, apps/api/src/collection/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 37, 38, 48c

## What to build
`POST /v1/admin/conversations/:id/messages` with a reason answers the messages, only when a report names that Conversation, and writes a `conversation.read` audit record before it answers (ADR-0075).

## Acceptance criteria
- [ ] A Conversation no report names is 403 with a sentence, and nothing is written.
- [ ] A missing or empty reason is 400, and nothing is written.
- [ ] The audit record (target type `conversation`, reason, the report it rests on) is written first; if it cannot be written, no messages are answered.
- [ ] Each open is its own record; a second read writes a second record.
- [ ] Admin: "Open messages" on the Conversation drill and the report drill, only when there is a report, through a Sheet with a reason. The messages show in the drill until Staff leaves it; nothing is cached across pages.

## Seams
HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- POST, not GET, because it needs a body and writes a record.
- The record holds no message text (ticket 14's rule).

## State 2026-12-04

Built on 32 (#620), so it carries 21 to 32 until they merge. ADR-0075 accepted by Nicklas on 2026-12-03.

Route: `POST /v1/admin/conversations/:id/messages` with `{ reason }` (1 to 500 characters, else 400). `openConversationForStaff` in `apps/api/src/collection/conversation-staff-read.ts` runs one transaction: an unknown Conversation is 404, one no report names is 403 with a sentence, and otherwise the `conversation.read` record (target type `conversation`, the reason, `after: { reportId, messageCount }`) is written before the messages are selected. A failing insert rolls back and answers 500 with no messages. The record names the newest report on the Conversation and holds no message text.

Answer: the messages oldest first, each with sender, kind, text, the Bid amount and state, and `hasPhoto`. A photo is only said to be there: its key and bytes are not served to Staff. Reading a reported photo needs its own route and record; not built.

Admin: `OpenMessages` on the Conversation drill (only when a report names it; otherwise a line says the messages cannot be opened) and on the report drill (only when the report came from a Conversation). A Sheet asks for the reason; the messages show in the drill until Staff leaves it, and nothing keeps them across pages. The Audit table names the action, links the Conversation and shows Report and Messages.

Before this ships: ADR-0075 says Collectors are told in the privacy text. That text is not part of this ticket.

Tests: `apps/api/tests/admin-conversations.test.ts` (7 new: guards, reason, no report, the read and its record, a record per read, no messages when the record cannot be written, every kind and the newest report), `apps/admin/src/pages/conversations.test.tsx` (5 new) and `report-drill.test.tsx` (2 new). 15 mutations, all caught.

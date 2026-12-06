# 32 · Staff can find a Conversation without reading it

Status: merged on development 2026-12-04
Blocked by: 21
write-scope: packages/api-contract/src/admin/**, apps/api/src/collection/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 48a, 48b

## What to build
A Conversations chip under User Data and a Conversation drill. Both show who is talking, the UserJersey, the Bids and whether it was reported. Neither shows message text.

## Acceptance criteria
- [ ] `GET /v1/admin/conversations` is paged (`rows`, `total`), newest activity first, searchable by handle, filterable by reported. A row has the two Collectors, the UserJersey, the latest Bid and its state, the message count and whether a report names it.
- [ ] `GET /v1/admin/conversations/:id` has the two Collectors, the UserJersey, every Bid with state and time, the message count and its reports.
- [ ] No response from either route contains message text, for any role. A test reads every field of both.
- [ ] The drill shows the messages as closed. Opening them is ticket 33.
- [ ] Reading these routes writes no audit record.

## Seams
HTTP against a real Postgres with Conversations that have messages; Admin behaviour tests against a fake API.

## Notes
- Collection owns the Conversation rows (spec, Conversations); the admin controller calls its read.

## State 2026-12-03

Built on 29 (#619), so it carries 21 to 29 until they merge. It needs only 21; it is stacked because the Admin shell and the User Data chips changed in 23.

Contract: `packages/api-contract/src/admin/conversations.ts`. No schema has a field for message text; every object is strict.

Read: `apps/api/src/collection/conversation-staff-read.ts` (Collection owns the rows). It never selects `body` or `image_object_key`. A Conversation is between two Collectors, not about one UserJersey, so a row's UserJersey is the one the latest message naming a jersey was about, from the snapshot on that message; its `id` is null once the jersey is gone. The latest Bid is the newest `bid` message. `reported` is whether any report names the Conversation. Newest activity is `conversation.updated_at`. Search matches either Collector's handle, with LIKE wildcards escaped.

Routes: `GET /v1/admin/conversations` (`q`, `reported`, `limit`, `offset`) and `GET /v1/admin/conversations/:id` in `AdminConversationsController`; `AdminCollectionService` names each jersey's club or national team. Neither writes an audit record.

Admin: a Conversations chip under User Data (`ConversationsTable`: search by handle, Reported filter, both in the address) and `/collectors/conversations/:id` (`ConversationDrillPage`): the two Collectors, the message count with the messages closed, every Bid with its jersey, and the reports from it. Nothing opens the messages; that is 33.

Tests: `apps/api/tests/admin-conversations.test.ts` (6: guards, order, fields, paging, search, filter, drill, no message text or photo key in any answer, no audit record) and `apps/admin/src/pages/conversations.test.tsx` (6). 20 mutations, all caught. Not checked in a browser.

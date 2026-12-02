# 33 · Staff can read a reported Conversation, with a reason

Status: draft
Blocked by: 32, ADR-0075 accepted
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, apps/api/src/collection/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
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

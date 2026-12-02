# 32 · Staff can find a Conversation without reading it

Status: draft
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

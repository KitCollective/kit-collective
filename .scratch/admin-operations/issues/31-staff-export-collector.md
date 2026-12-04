# 31 · Staff can export a Collector's data for them

Status: draft
Blocked by: none
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, apps/api/src/identity/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 46

## What to build
`GET /v1/admin/collectors/:userId/export` answers what `GET /v1/identity/export` answers for that Collector, through the same function, and writes a `user.exported` audit record.

## Acceptance criteria
- [ ] The body equals the Collector's own export for the same rows.
- [ ] The audit record is written before the answer; if it cannot be written, there is no answer.
- [ ] 404 for an unknown User; 401 and 403 as every admin route.
- [ ] Admin: Export on the Collector drill downloads the file with the bearer, not through a URL with a token.

## Seams
HTTP against a real Postgres, comparing the two exports.

## Notes
- A GET that writes is allowed here on purpose: the read itself is the action that must be recorded (as a Staff read of a Conversation, ADR-0075).

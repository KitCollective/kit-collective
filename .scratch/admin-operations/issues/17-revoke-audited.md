# 17 · A Staff revoke shows in the audit log and in the Collector's Auth events

Status: draft
Blocked by: 14
write-scope: apps/api/src/identity/**, apps/api/src/admin/admin-collection.controller.ts, packages/domain/src/**, packages/db/**, packages/api-contract/src/identity/**, apps/admin/src/pages/auth-event-labels.ts, apps/admin/src/pages/**
Stories: 26, 28, 32

## What to build
When Staff revokes a Collector's sessions, the session delete, the audit record and a new Auth event of kind `staff_revoke` are written in one transaction. The Collector's own revoke-all stays an ordinary `logout` event, as today.

## Acceptance criteria
- [ ] A Staff revoke writes one audit record (target: the Collector; after: how many sessions ended) and one Auth event of kind `staff_revoke` on the Collector.
- [ ] The Collector's Auth events, in Admin and on `GET /v1/identity/auth-events`, show it as a Staff action, without naming which Staff account did it.
- [ ] A revoke for an unknown User is 404 and writes nothing.
- [ ] Admin's Auth event labels handle the new kind; the exhaustive switch does not fall through.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). Migration number is taken when the work starts (a new value on `auth_event_kind`).

## Notes
- The app does not show Auth events today, so there is no Expo copy to add.

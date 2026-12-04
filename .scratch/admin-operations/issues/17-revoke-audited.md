# 17 · A Staff revoke shows in the audit log and in the Collector's Auth events

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/api/src/identity/**, apps/api/src/admin/admin-collection.controller.ts, packages/domain/src/**, packages/db/**, packages/api-contract/src/identity/**, apps/admin/src/pages/auth-event-labels.ts, apps/admin/src/pages/**, .scratch/admin-operations/**
Stories: 26, 28, 32

## What to build
When Staff revokes a Collector's sessions, the session delete, the audit record and a new Auth event of kind `staff_revoke` are written in one transaction. The Collector's own revoke-all is unchanged.

## Acceptance criteria
- [x] A Staff revoke writes one audit record (target: the Collector; after: how many sessions ended) and one Auth event of kind `staff_revoke` on the Collector.
- [x] The Collector's Auth events, in Admin and on `GET /v1/identity/auth-events`, show it as a Staff action, without naming which Staff account did it.
- [x] A revoke for an unknown User is 404 and writes nothing.
- [x] Admin's Auth event labels handle the new kind; the exhaustive switch does not fall through.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). Migration number is taken when the work starts (a new value on `auth_event_kind`).

## Notes
- The app does not show Auth events today, so there is no Expo copy to add.

## State 2026-12-02

Built. Migration 0069 adds `staff_revoke` to `auth_event_kind`. `revokeAllSessionsAsStaff` deletes the sessions, adds the Auth event and writes the record `sessions.revoked` (after: `sessionsEnded`) in one transaction; when the record cannot be written, no session ends. A revoke of a Collector with no session left is still recorded, with `sessionsEnded: 0`.

The ticket said the Collector's own revoke-all writes a `logout` event today. It writes nothing, and that is unchanged.

The Collector's own Auth events show the event with no Staff id or e-mail. Admin labels it "Sessions ended by Staff"; the label is not in the design lock. An Admin built before this, reading a Collector with this event, fails to parse the list: deploy API and Admin together. The app does not read Auth events.

Tests in `admin-revoke-audit.test.ts` and `auth-event-labels.test.ts`.

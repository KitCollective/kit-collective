# 14 · A role change leaves a Staff audit record

Status: merged on development 2026-12-02
Blocked by: none
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/audit/**, apps/api/src/app.module.ts, apps/api/src/admin/admin-collection*.ts, apps/api/src/admin/admin-audit.controller.ts, apps/api/src/admin/admin.module.ts, .scratch/admin-operations/**
Stories: 26, 28, 31

## What to build
The Staff audit log, end to end for one action. A table, one write function that runs inside the caller's transaction, a closed list of actions in `packages/domain`, and a read route. The first action through it is a role change, which already runs in a transaction (ticket 02).

## Acceptance criteria
- [x] Granting or removing Staff access writes one record: actor, action, target type and id, before, after, reason (null here), time.
- [x] A refused role change (self-demote, last Staff) writes no record, and a record cannot exist without its change: a failure after the record is written rolls both back.
- [x] `GET /v1/admin/audit` answers newest first, paged with `limit` and `offset` (`rows`, `total`), filterable by actor, action, target type and target id. A bad filter is 400.
- [x] There is no route that changes or removes a record, and the database refuses `UPDATE` and `DELETE` on the table.
- [x] Before and after hold only the fields the action changed. No e-mail address, message text or photo bytes.
- [x] 401 without a session and 403 for a Collector on the read route.

## Seams
`packages/api-contract` `/v1` over HTTP (existing), against a real Postgres. The first commit is the failing test that shows a role change leaves no trace. Migration number is taken when the work starts.

## Notes
- Actor and target are ids without foreign keys, so deleting a User does not delete or rewrite the trail. Who the actor was is resolved for display at read time; a deleted actor reads as deleted.
- The write function is the one way in; later tickets call it from billing, identity, collection and Vision. It lives in its own module (`apps/api/src/audit`) because Billing and Identity own their writes (spec, Module ownership).
- The webhook outbox from Milestone 8 is written beside the record later; not now.

## State 2026-12-02

Built. Migration 0068 adds `staff_audit` and a trigger that refuses `UPDATE` and `DELETE` for every role. The closed lists are `STAFF_AUDIT_ACTIONS` and `STAFF_AUDIT_TARGET_TYPES` in `packages/domain`; the table stores them as text, so a new action needs no migration. `recordStaffAction(tx, …)` in `apps/api/src/audit` is the one writer; the read route is `GET /v1/admin/audit` in a controller of its own.

A role change records `staff_access.changed` with the role before and after, inside the transaction that locks the Staff rows (ticket 02). A role change that changes nothing writes no record. When the record cannot be written, the role does not change.

The read resolves the actor's and the target's e-mail at read time; a deleted one reads as null. The e-mail is not stored in the record.

Not covered yet: the filters on action and target type, and the target label per target type, cannot be told apart while there is one action and one target type. Ticket 15 adds a second action and tests the filters; the label join is a guard against a shared id and stays untested. `CONTEXT.md` still says the audit log is "not built"; it is outside this write-scope.

Tests in `admin-audit.test.ts`.

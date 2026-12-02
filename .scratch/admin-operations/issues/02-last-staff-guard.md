# 02 · The last Staff account cannot be demoted

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/admin/admin-collection.service.ts
Stories: 3

## What to build
Two demotes at the same moment cannot leave zero Staff access. The count and the update run in one transaction that serialises demotes.

## Acceptance criteria
- [x] Two concurrent demotes of the last two Staff accounts leave exactly one.
- [x] Demoting the last account is a 4xx with `LAST_ADMIN_DEMOTE`.
- [x] Self-demote still fails with `SELF_DEMOTE`; promote still works.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. Concurrency needs a real Postgres, two connections.

## State 2026-12-01

Built. Tests in `admin-last-staff.test.ts`, on two real connections. `LAST_ADMIN_DEMOTE` is reachable only in a race: an acting owner always counts as one. Not covered: a Staff member deleting their own account in the app has no last-Staff guard.

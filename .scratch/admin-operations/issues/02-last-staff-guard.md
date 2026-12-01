# 02 · The last Staff account cannot be demoted

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-collection.service.ts
Stories: 3

## What to build
Two demotes at the same moment cannot leave zero Staff access. The count and the update run in one transaction that serialises demotes.

## Acceptance criteria
- [ ] Two concurrent demotes of the last two Staff accounts leave exactly one.
- [ ] A plain demote of the last account is a 4xx with `LAST_ADMIN_DEMOTE`.
- [ ] Self-demote still fails with `SELF_DEMOTE`; promote still works.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. Concurrency needs a real Postgres, two connections.

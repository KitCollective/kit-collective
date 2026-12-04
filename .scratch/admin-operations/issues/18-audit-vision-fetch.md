# 18 · Vision decisions and Fetch kits are audited

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/api/src/admin/admin-vision*.ts, apps/api/src/admin/kit-fetch-run.service.ts, apps/api/src/admin/admin-catalog.controller.ts, packages/domain/src/**, .scratch/admin-operations/**
Stories: 26, 28

## What to build
Apply and Dismiss on a Vision improve, and starting Fetch kits, write their record in the transaction that changes the row.

## Acceptance criteria
- [x] Apply records the alias written (entity and text) and the status before and after; Dismiss records the status.
- [x] An Apply or Dismiss refused with 409 (ticket 07) writes no record.
- [x] Starting Fetch kits records the club and season with the run id. A second start that receives the running run writes no new record.
- [x] The end of a run is not a Staff action and writes no record; the run itself holds it.

## Seams
`packages/api-contract` `/v1` over HTTP (existing).

## Notes
- Refreshing Sentinel detections (`POST /admin/auth/security/refresh`) is left out on purpose: it copies what Sentinel already decided and changes nothing on a User or a record Staff chose. Say so in the review if you disagree.

## State 2026-12-02

Built. New actions `vision_improve.applied`, `vision_improve.dismissed` and `kit_fetch.started`, and the target types `vision_improve` and `club`.

Apply records the status before and after, and for an alias the entity and the trimmed text, also when the alias was there already. Dismiss now runs in a transaction, so its record is written with the status change. When the record cannot be written, the improve stays proposed and no alias is written.

Starting Fetch kits inserts the run and the record in one transaction, and the work starts after the commit; inside it, the work could not see its own run. A record that cannot be written starts no run. The end of a run writes no record.

A club target has no label yet: the read resolves labels for users only. Ticket 19 decides how targets other than users are named.

Tests in `admin-audit-vision-fetch.test.ts`.

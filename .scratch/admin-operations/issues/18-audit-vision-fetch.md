# 18 · Vision decisions and Fetch kits are audited

Status: draft
Blocked by: 14
write-scope: apps/api/src/admin/admin-vision*.ts, apps/api/src/admin/kit-fetch-run.service.ts, apps/api/src/admin/admin-catalog.controller.ts, packages/domain/src/**
Stories: 26, 28

## What to build
Apply and Dismiss on a Vision improve, and starting Fetch kits, write their record in the transaction that changes the row.

## Acceptance criteria
- [ ] Apply records the alias written (entity and text) and the status before and after; Dismiss records the status.
- [ ] An Apply or Dismiss refused with 409 (ticket 07) writes no record.
- [ ] Starting Fetch kits records the club and season with the run id. A second start that receives the running run writes no new record.
- [ ] The end of a run is not a Staff action and writes no record; the run itself holds it.

## Seams
`packages/api-contract` `/v1` over HTTP (existing).

## Notes
- Refreshing Sentinel detections (`POST /admin/auth/security/refresh`) is left out on purpose: it copies what Sentinel already decided and changes nothing on a User or a record Staff chose. Say so in the review if you disagree.

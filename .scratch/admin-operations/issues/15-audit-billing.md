# 15 · Comp and Offer changes are audited

Status: draft
Blocked by: 14
write-scope: apps/api/src/billing/**, apps/api/src/admin/admin-billing.controller.ts, apps/api/src/admin/admin-collection*.ts, packages/domain/src/**
Stories: 26, 28

## What to build
A Comp grant and an Offer change write their audit record in the same transaction as the change, through the function from ticket 14.

## Acceptance criteria
- [ ] A Comp records the Entitlement's source and expiry before and after, with the Collector as target.
- [ ] An Offer change records only the fields that changed, before and after.
- [ ] A refused Comp (live store Entitlement, past date) and a refused Offer change write no record.
- [ ] Two Comps for the same Collector at the same moment leave two records whose before and after chain, not two with the same before.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The audit record is read back through `GET /v1/admin/audit`, not from the table.

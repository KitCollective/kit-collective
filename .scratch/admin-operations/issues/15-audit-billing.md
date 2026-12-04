# 15 · Comp and Offer changes are audited

Status: merged on development 2026-12-02
Blocked by: 14
write-scope: apps/api/src/billing/**, apps/api/src/admin/admin-billing.controller.ts, apps/api/src/admin/admin-collection*.ts, apps/api/src/audit/**, packages/domain/src/**, .scratch/admin-operations/**
Stories: 26, 28

## What to build
A Comp grant and an Offer change write their audit record in the same transaction as the change, through the function from ticket 14.

## Acceptance criteria
- [x] A Comp records the Entitlement's source and expiry before and after, with the Collector as target.
- [x] An Offer change records only the fields that changed, before and after.
- [x] A refused Comp (live store Entitlement, past date) and a refused Offer change write no record.
- [x] Two Comps for the same Collector at the same moment leave two records whose before and after chain, not two with the same before.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The audit record is read back through `GET /v1/admin/audit`, not from the table.

## State 2026-12-02

Built. New actions `entitlement.comp_granted` and `offer.changed`, and the target type `offer`.

A Comp now runs in a transaction that locks the Collector's User row, reads the Entitlement, and keeps the single conditional upsert from ticket 01, so a store purchase still cannot be overwritten. The lock makes Comps for one Collector wait for each other; without it, two at once both recorded the state before either. A Comp that changes neither source nor expiry writes no record. An unknown Collector is now refused inside the transaction (404), not by a read before it.

An Offer change locks the Offer row, and records only the fields that changed. A save that changes nothing writes no record.

The filters on action and target type from ticket 14 are now tested. The target label's join on target type is a guard against an id shared by two kinds of target and cannot be told apart in a test.

Tests in `admin-audit-billing.test.ts`; the two races are forced with an uncommitted row and `waitForBlockedQueries`, as in ticket 02.

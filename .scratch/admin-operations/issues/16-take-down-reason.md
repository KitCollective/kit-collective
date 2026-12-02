# 16 · A Take-down needs a reason and is audited

Status: draft
Blocked by: 14
write-scope: apps/api/src/admin/admin-collection*.ts, apps/api/src/collection/**, packages/api-contract/src/admin/collectors.ts, packages/domain/src/**, apps/admin/src/pages/CollectorJerseyDrillPage.tsx, apps/admin/src/components/**, .scratch/admin-operations/**
Stories: 27, 28

## What to build
`DELETE …/jerseys/:jerseyId` requires a reason. The Take-down Sheet in Admin asks for it, and the record holds it. The owner's mail already prints a reason; it now always has one.

## Acceptance criteria
- [ ] A Take-down without a reason, or with only spaces, is 400 and changes nothing.
- [ ] The Take-down Sheet has a required reason field, sends it, and keeps the Sheet open with the message on a refusal.
- [ ] The record holds the reason and, as before, what identifies the UserJersey (club, season, type), with the owner as target. No photo bytes or keys.
- [ ] The record is written in the row transaction. A failed Take-down (ticket 03) writes no record.
- [ ] Owner's own delete writes no Staff record.

## Seams
`packages/api-contract` `/v1` over HTTP (existing); the Sheet with a behaviour test against a fake API.

## Notes
- The reason field's label and placement are not in the design lock; flag it, do not invent a list of reasons (the reason list comes with Milestone 3).

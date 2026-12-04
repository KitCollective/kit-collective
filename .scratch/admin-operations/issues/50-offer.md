# 50 · The Offer shows what a change touches and asks before it changes

Status: draft
Blocked by: 42
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/billing/**
Stories: 107, 108

## What to build
The Offer page shows the two store products and the trial as rows (label, value, who changed it last), how many Collectors are on the Offer, and whether store notifications are connected. A change opens the sheet with now and after and a reason.

## Acceptance criteria
- [ ] Each change shows now → after, asks for a reason and writes an audit record with both values; an unchanged value cannot be saved.
- [ ] The count of Collectors on the Offer comes from the API.
- [ ] Store notifications show "Not connected" until Milestone 8 connects them; nothing pretends they are.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Offer admin endpoints over HTTP; Admin behaviour tests against a fake API.

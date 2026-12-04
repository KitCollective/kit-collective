# 49 · Security: sign-ins and detections in one place, each detection ends in a decision

Status: draft
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/identity/**
Stories: 104, 105

## What to build
A Security place with two Segmented views: Sign-ins (who, event, method, device, masked address) and Detections (what, who, severity, state). An open detection offers Mark reviewed with a reason and Revoke sessions from its row.

## Acceptance criteria
- [ ] Both views run on the data table with search, sort and filters with counts (event, method; severity, state).
- [ ] Mark reviewed opens the sheet with a reason, closes the detection and writes an audit record; a reviewed one cannot be reviewed again (409).
- [ ] Revoke sessions from the row uses the existing revoke and its audit record.
- [ ] Addresses stay masked as today.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Auth ops admin endpoints over HTTP; Admin behaviour tests against a fake API.

## Notes
- Story 106 (open detections on Overview) waits for Overview in Milestone 5.

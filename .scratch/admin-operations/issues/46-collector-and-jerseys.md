# 46 · A Collector's page and the Jerseys list on the new layout

Status: draft
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**
Stories: 89 to 93 for Collectors' pages and UserJerseys

## What to build
Move the Collector page onto the record layout and the UserJerseys list onto the data table, with the jersey identity cell and its photo.

## Acceptance criteria
- [ ] The Collector page: avatar 56 px, handle, e-mail and state in the header with the actions on the right (reversible first); the rail holds details and data requests.
- [ ] Their UserJerseys and the Staff actions on them use the data table and the audit rows that exist today; 3:4 photo cards and a timeline are not built (not in the lock; flag).
- [ ] The Jerseys place lists every UserJersey with the jersey cell, owner, visibility and Hidden by Staff as a status pill; search, sort and filters with counts on visibility and state.
- [ ] A UserJersey page keeps its photos and actions in the record layout.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/users/:id` and the UserJersey list over HTTP; Admin behaviour tests against a fake API.

## Notes
- Photo cards (3:4) and the Staff action timeline need a short `/to-design` Gap before they replace the tables here (decided 2026-12-04).

# 46 · A Collector's page and the Jerseys list on the new layout

Status: built
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, packages/api-contract/tests/**, apps/api/src/admin/**, apps/api/tests/**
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

## State 2026-12-05

Built (this PR): the Jerseys list on the shared data table, a Collector's page and a UserJersey's page in the record layout.

API: `/v1/admin/collectors/jerseys` is the data table's list: `q` (club or national team name in any language, season, handle, e-mail), `owner` (one Collector's UserJerseys; their count is then `totalAll`), `sort` (`added`, `club`, `owner`) and `direction`, `visibility` and `state` (`shown`, `hidden`) as repeatable filters, values ORed within one and filters ANDed. It answers `total`, `totalAll`, `facets` (each filter's values with their count under the search, the owner and the other filter) and per row the owner's handle and role, Jersey visibility, Hidden by Staff and the date added. The club name and its sort are the one Admin shows (English, then the default, then Danish). `/v1/admin/collectors/:id` now answers the `handle`.

Admin:
- `/jerseys` is `UserJerseysTable`, 25 a page: the jersey cell (36 × 48 photo, an empty slot without one; club over `season · type` in mono; a dash for a side with no name), the owner as a person cell, Visibility, State (Hidden by Staff as a status pill), Added; sort on Jersey (by club), Owner and Added; Visibility and State as filters with counts, in the address. The row menu: Open, Open the owner, Staff actions in the audit log.
- The identity cells are shared (`components/IdentityCells.tsx`: `PersonCell`, `JerseyCell`); the Collectors table uses `PersonCell`.
- A Collector's page is `RecordPage`: the 56 px avatar of initials (ink for Staff), `@handle` over the e-mail, a status pill (Suspended in danger, Staff or Active) and the live plan. On the right Grant comp, Suspend or Lift suspension (the reversible action, so the plain button), and a More actions menu with Staff access (disabled with the reason when it may not be used) and Revoke sessions last in danger. The main column: their UserJerseys on the same data table (`owner`), the Staff actions (the audit rows that exist), the Auth events. The rail: Plan, Jerseys, Joined, Role, who suspended them and why, and Data requests (Export data, then Delete account in red text).
- A UserJersey's page is `RecordPage`: club · season, Hidden by Staff as a pill, Hide or Restore then Take down in red text, the photos in the main column, type, size, condition and who hid it in the rail.
- `RecordPage` takes an optional `subtitle` (under the name) and `rail` (under the details); `SuspendCollector` uses ticket 45's `inHeader` (only the button, plain, for a record header), which now also shows why it is disabled on your own account. All additive.

Gaps (flagged, not invented):
- Record-page photo cards in 3:4 and the Staff action timeline are not built (Admin 2.0 · 6, deferred); the jerseys are the data table and the Staff actions the audit rows, as the ticket says. They need a `/to-design` Gap.
- The 56 px avatar is the ticket's size; the lock names only the 32 px avatar in the identity cell, so the initials keep the 32 px cell's type. Admin has no Collector photo (the API serves none), so the avatar is initials everywhere.
- The lock does not say whether a shown UserJersey gets a State pill; only Hidden by Staff has one, and the column is empty otherwise.
- The old shell's jersey table in `CollectorsPage` is no longer reachable from a route; it stays for ticket 53, which deletes the old shell.

Tests: `apps/api/tests/admin-user-jerseys-table.test.ts` (new, 8); `apps/admin/src/pages/user-jerseys-table.test.tsx` (new, 19), `collector-record-page.test.tsx` (new, 11), `components/identity-cells.test.tsx` (new, 1); `collector-suspend`, `collector-staff-actions`, `collector-delete`, `collector-export`, `drill-loading`, `collectors-paging`, `list-view` and `report-drill` follow the record page (More actions menu, the handle, the jerseys' table with its own field, busy state and error, 25 a page).

Mutation test: 57 mutations over the Admin code (the Jerseys table, the identity cells, both record pages, `SuspendCollector`, `RecordPage`) and 26 over `listAllJerseys` and its controller; every one is caught by a test (one Admin mutation was a no-op and is not counted as a survivor).

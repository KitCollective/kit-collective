# 53 · The old shell's pieces are gone, and the Milestone 9 demo holds

Status: built
Blocked by: 43 to 52
write-scope: apps/admin/src/**, .scratch/admin-operations/**, docs/design-system.md, apps/api/src/admin/admin-audit.controller.ts, apps/api/src/audit/staff-audit.ts, apps/api/tests/**, packages/api-contract/src/admin/**, scripts/check-admin-design-tokens.mjs, scripts/check-admin-stamdata-navigation.mjs
Stories: the completion of Milestone 9

## What to build
Delete what the old shell left: the old data table styles, `FiltersSheet`, `HeaderSearch`, zebra and waffle CSS, native selects, `ConfirmSheet`. Move the Audit log onto the data table. Then hold the demo.

## Acceptance criteria
- [x] No page imports a removed piece; a test lists the old class names and fails if any is in the build.
- [x] The Audit log runs on the data table with filters with counts on action and target.
- [x] `docs/design-system.md`: the superseded `admin` lines are removed now that no page uses them (Nicklas approves the edit).
- [x] Demo, in a browser: Find opens a Collector; Collectors filtered to trials and sorted by join date; a Vision miss read in plain words and a proposal applied; the Offer asks before it changes.
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
Admin build and behaviour tests; the demo in a browser.

## State 2026-12-05

Write-scope widened by the paths the Audit facets and the ratchets needed: the audit controller and service in the API, its tests, the audit contract, and the two Admin ratchets under `scripts/`.

API: `GET /v1/admin/audit` takes `action`, `targetType` and `actorId` repeated (values in one filter are OR, filters are AND) and answers `totalAll` and `facets` for action, target type and Staff (`actor`, with its e-mail, null once the account is gone, listed last). Each facet is counted under the other filters and the one target, not its own. `targetId` stays one value.

Admin: `/audit` is the shared data table, 25 a page, newest first: When, Staff, Action (identity), Target, Reason and Changes (before → after per field). Action, Target and Staff are filters with counts, in the address as `audit_action`, `audit_target` and `audit_actor` (comma separated; a value no filter has is dropped). The address other pages link to keeps working: a toast's "View in audit log" (`audit_action`, `audit_target`, `audit_target_id`) and the Collectors row menu (`audit_target=user&audit_target_id=…`); the one target shows as a "One target" token with its count and goes with Clear all. A row opens its target's page; its menu has Open the target, Actions by the same Staff member and Actions on the same target. An old User Data address moves here with its filters.

Deleted: `CollectorsPage` (the old User Data tabs) and `HeaderSearch` with the top bar's slot for it; the last native selects (a club's season, a job's page state) are the shared `Select`; the data table has one style, Admin 2.0's (no `data-table--v2` overlay, no zebra); the Filters sheet's, the top tabs', the identity strip's and the old audit's CSS. `FiltersSheet` and `ConfirmSheet` were already gone. `apps/admin/src/old-shell.test.ts` reads everything Admin is built from (source, CSS, `index.html`) and fails on any old class name, on zebra rows and on a native select; it was red against the old CSS.

Club page (asked for by Nicklas after the first review): Players, Jerseys and Honours are the Segmented control (`Club records`) instead of a chip group with tab roles and arrow keys; the chip group's CSS is gone, `chip-group`, `toolbar-chips` and `drill-tabs` are on the old-shell test's list, and the doc's club drill lines name the Segmented control (approved by Nicklas). The segments carry no count: the page reads one season's players and jerseys at a time and the honours apart, so no count for all three exists up front (flagged; the lock asks for a count in each segment).

Sheet (asked for by Nicklas): the Now → After table had no cell spacing, so "Status Open Applied" read as one line (the same on `development`). It now has the data table's anatomy at sheet size: full width, `space.gap.sm` above and below each cell, `space.gap.md` between columns, a `border.subtle` hairline above each value row. Admin 2.0 says only "Now → after when a value changes" and sizes nothing, so these values are the data table's tokens, not new ones (flagged for the lock). `sheet.test.tsx` measures the cells with Admin's own rules and was red against the old CSS.

Filter names (asked for by Nicklas): the API leaves a value with no rows out of its facet, so a chosen value with none lost its name, and the token read the raw value (Vision Proposals said "proposed" instead of "Open" once the last open proposal was applied). The Audit table's helper is now the shared `facetValues` in `DataTable.tsx`: every chosen value is kept, by its name, with 0 rows. Every filter whose names are the Admin's own uses it: Collectors (plan, role), Reports, Jerseys, Ingest (jobs, coverage, issues, mappings), Security, Vision and Audit. Filters named by the API (country, league, issue code) still show a chosen value with no rows by its code, as the name is not known without a row. Tests: Vision and Collectors, red first.

Club drill doc (asked for and approved by Nicklas): the paragraph under Patterns → Admin drill describes the record page instead of the identity strip ticket 47 replaced: Mark `lg` in the header, the facts in the right rail, the aliases and the Segmented control in the main column; the loading rows are at the data table's row height. Mark `lg` is named for the club header and the kit drill, the two places that use it. Found on the way, not fixed: the placeholder pulse (`.kit-skel`) has no `prefers-reduced-motion` rule, though the doc asks for still placeholders.

Ratchets, tightened: `check-admin-stamdata-navigation.mjs` reads every Admin page and component instead of a hand-picked list (one of which is gone); `check-admin-design-tokens.mjs` refuses any `.top-tab` rule instead of checking its underline.

`docs/design-system.md` (approved by Nicklas): the superseded `admin` lines are removed. The old admin taste, Regions and Usage (admin), the old Data table section and the Admin shell pattern become pointers to Admin 2.0; waffle, header cluster, Filters sheet, zebra, 48 px rows and native select go from Scope, Typography, Spacing, Tokens, Icon button, Search field, Chip, Sheet, Top tabs and Admin drill. The Rollout line says it is done.

Tests: API `admin-audit.test.ts` (6 new: values with counts and the total of all, OR within and AND across, counts without the own filter, one target and many actors, a gone actor listed last, the Staff filter without its own values); Admin `audit-table.test.tsx` (17, rewritten for the shared table), `old-shell.test.ts` (new, 5), and the tests that drove the old Jerseys chip or a native select now go through `/jerseys` and the shared Select.

Mutation runs: API 16 over the facets, filters, totals, ordering and the repeated parameters: 13 caught first, the rest closed by tests for the Staff facet without its own filter, Staff whose account is gone listed last, and two Staff ORed. Admin 36 over the Audit table, its address and the old-shell test: 33 caught first, the rest closed by tests for a second Target value, the one target's count and Clear all dropping it.

Demo, in the browser on the local demo database `kit_demo41` (migrated, demo rows seeded): Find (`⌘K`, "anna") opens Anna's Collector page; Collectors filtered to Plan Trial and sorted by Joined (3 of 8); a Vision miss reads in the row as the suggestion struck through, 2/3 right and "Unknown name", with "Why suggestions missed" above; the proposal "FC Kbh" → FC København applied with a reason, and its toast's audit address shows the record on the new Audit table; the Offer's trial change asks first ("Change the trial?", Now 3 → After 7, a reason required) and changes nothing on Cancel. No console errors.

Checks: `pnpm lint:anti-slop`, every `scripts/check-*.mjs`, `check-pr-write-scope.mjs` with the line above, Admin and API typecheck, Admin 630 tests and API audit 26 tests green.

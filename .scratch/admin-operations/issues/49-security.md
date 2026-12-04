# 49 · Security: sign-ins and detections in one place, each detection ends in a decision

Status: built
Blocked by: 42, 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, packages/api-contract/tests/**, packages/domain/src/**, packages/db/src/schema/**, packages/db/migrations/**, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/identity/**
Stories: 104, 105

## What to build
A Security place with two Segmented views: Sign-ins (who, event, method, device, masked address) and Detections (what, who, severity, state). An open detection offers Mark reviewed with a reason and Revoke sessions from its row.

## Acceptance criteria
- [x] Both views run on the data table with search, sort and filters with counts (event, method; severity, state).
- [x] Mark reviewed opens the sheet with a reason, closes the detection and writes an audit record; a reviewed one cannot be reviewed again (409).
- [x] Revoke sessions from the row uses the existing revoke and its audit record.
- [x] Addresses stay masked as today.
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The Auth ops admin endpoints over HTTP; Admin behaviour tests against a fake API.

## Notes
- Story 106 (open detections on Overview) waits for Overview in Milestone 5.

## State 2026-12-04

Built on 41, 42, 43 and 44 (#661, merged into this branch because it was still in the queue).

API (`/v1/admin/auth`, the data table contract):
- `GET events` (Sign-ins) takes `q` (handle or e-mail), `sort` (`when`, `who`), `direction`, repeatable `event` and `method` (`google`, `facebook`, `none`), `limit`, `offset`. A row carries who (handle and e-mail, or null), the event, the provider, the device and a masked address. It answers `total`, `unfilteredTotal` and `facets` (each value's count under the search and the other filter). An unknown value is 400.
- `GET security` (Detections) takes `q` (what, summary, handle or e-mail), `sort` (`detected`, `severity`), repeatable `severity` (`high`, `medium`, `low`, `none`) and `state` (`open`, `reviewed`). A row carries who, the severity, the state and when it was reviewed. Severity facets come most severe first.
- `POST security/:detectionId/review` with a reason (1 to 500) marks an open detection reviewed and writes `auth_detection.reviewed` on target `auth_detection` (before and after state, the reason) in one transaction. A reviewed one is 409 "This detection is already reviewed."; two reviews at once let one through. Unknown id 404, bad id or reason 400, Staff only.
- Migration `0076_auth_detection_review`: `auth_security_detection` gains `severity` (checked against the closed list), `reviewed_at` and `reviewed_by` (no foreign key, as in the audit log). A Sentinel refresh stores Sentinel's `severity` when it is one of the list (any case), else none, and leaves a review in place.
- The address is masked in the API (IPv4 without its last part, IPv6 to its first three groups); the full address never leaves it. The device is the platform the user agent names (iPhone, iPad, Android, iOS, Mac, Windows, Linux), else none.

Admin: `SecurityPage.tsx` replaces the two old tables on `/security`: the Segmented views Sign-ins and Detections (each with its total), both on the shared data table, 25 a page, with search, sort, filters with counts (Event, Method; Severity, State), view, filters, sort and page in the address; switching views clears the other view's search, sort and filters. Opening Detections refreshes Sentinel once per opening, as before, with the same message when it fails. A row opens its Collector. A detection's menu: Mark reviewed (Sheet with a reason, toast to the audit record; a 409 shows in the Sheet), Open collector, Staff actions in the audit log, and Revoke sessions (the existing revoke and its `sessions.revoked` record). Unavailable items stay with their reason. `/collectors?table=auth-security` now opens `/security?view=detections`. The audit log names the new action and target and links a detection record to Detections.

Not as written:
- The ticket's write-scope missed the schema, the migration, the domain lists and the contract tests a stored severity and state need; widened here.
- Severity: Sentinel documents no severity field. Admin keeps one when Sentinel sends `low`, `medium` or `high`; every detection stored before, or without it, is "Unrated". The list of three is an assumption to confirm.
- Method: a sign-in without a provider (e-mail and password, a lockout, Staff ending sessions) is "No provider"; the lock names no word for it.
- Tones: High is a `danger` pill, Medium a `warning` pill, Low, Unrated and both states neutral. The lock allows tones on states that need attention but does not say which severities do; flagged for the lock.
- Mark reviewed has no quick reasons: none are decided for it (the list in `quick-reasons.ts` is Nicklas's).
- Mark reviewed sits in the row menu, not as a visible small button: the data table has no slot for one yet.
- Times show as `YYYY-MM-DD HH:MM` in UTC in `mono`; the lock names the ISO date only.
- A Segmented count is each view's total, read with a one-row request for the view that is not open.

Tests (API 1399 of 1399, Admin 415, api-contract 232): `apps/api/tests/admin-security.test.ts` (23), `apps/api/tests/sign-in-view.test.ts` (21), one more case in `admin-paged-auth-ops.test.ts` (Sentinel's severity), `packages/api-contract/tests/auth-security.test.ts` (4), `apps/admin/src/pages/security-page.test.tsx` (19). `auth-ops-paging.test.tsx`, `auth-ops.test.ts`, `list-view.test.tsx`, `admin-routes.test.tsx` and `places.test.ts` now describe the Security page instead of the old tables (25 a page, the views, the new address).

Mutations: 56, all caught (reviewing without the open check, 404 and 409 swapped, the reason or before state dropped, a facet counting its own filter, search without handle or summary, severity rank and facet order, state inverted, `unfilteredTotal` filtered, the address unmasked or masked wrongly, each device rule, user and sort and direction, Sentinel's severity case and storage, a refresh reopening a review, each controller filter and search, and on the page: the refresh once per opening and its reset, the stale-refresh guard, the trimmed reason, the disabled reasons, the reread after review, clearing on a view switch, the pill tones, the other view's count, the filter parameters, the confirm gate, opening a row without a Collector, the toast's audit link, the time format, the address filter values, "No account", and the old address of Auth security). Two of the first run survived because the page cleared the refresh message twice; the second guard is gone.

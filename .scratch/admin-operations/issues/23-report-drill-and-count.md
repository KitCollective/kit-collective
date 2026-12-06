# 23 · A report drill, and the open count in the shell

Status: merged on development 2026-12-04
Blocked by: 21
write-scope: packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/moderation/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 35, 36

## What to build
`GET /v1/admin/reports/:id` and a report drill in Admin: the report, the reported Collector's public profile facts, their non-private UserJerseys, and earlier reports about them. The open count shows in the shell.

## Acceptance criteria
- [x] The drill shows reason, reporter, time and status, and the Close action from 21.
- [x] The reported Collector's facts are the public ones a Collector sees on a Peer profile (handle, avatar, city when shown), not e-mail or phone.
- [x] Their UserJerseys are the ones another Collector could see; Private ones are not listed.
- [x] Earlier reports about the same Collector are listed newest first with status, each linking to its drill.
- [x] The open count shows on the User Data entry and the Reports chip, and updates after a close without a reload. Zero shows nothing.
- [x] 404 for an unknown report; 401 and 403 as every admin route.

## Seams
HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- The count is a read of `total` with `status=open, limit=1`, not a new route, unless that proves too slow.
- Where the count sits is a design-system gap; flag it.

## State 2026-12-02

Built. `GET /v1/admin/reports/:id` answers the report, the reported Collector, their UserJerseys other Collectors can see and earlier reports about them. `AdminReportDrillService` in the admin module only composes reads from their owners:

- the report and earlier reports from the moderation service (`getReport`, `listReportsAbout`, newest first, the current one left out, the first 50 and the total);
- the profile from `IdentityService.getPeerProfile` read as the Collector's own peer view, so a block between Staff and them does not hide it and the facts are the public ones. The city is only there when the Collector shows it; no e-mail or phone;
- the jerseys from `AdminCollectionService.listCollectorJerseys` with a new `visibleToOthers` option that leaves out Private ones (ticket 25 adds Hidden by Staff there).

Admin: a report row opens `/collectors/reports/:reportId`. The drill shows status, filed, by, from and the reason; the reported Collector with avatar or initials, place, about and a link to the Collector drill; their visible jerseys (each opens the Collector jersey drill); earlier reports (each opens its drill). An open report has Close report, the same Sheet as the table (now `CloseReportSheet`), and a closed one shows who closed it, when and the note.

The open count is read once in the shell (`/admin/reports?status=open&limit=1`, the list's `total`, no new route) and given to pages through the shell context with `reportsChanged()`. It shows as a badge on the place menu button and on the Reports chip, and as a line under User Data in the place menu; zero shows nothing. A close in the table or on the drill reads it again.

Not covered: the badge, the place-menu line, the avatar slot and the report person block are not in `docs/design-system.md`. More than 50 jerseys or earlier reports show the first 50 and "Showing 50 of N", with no pager. The jersey drill opened from the report still includes Private jerseys' facts as it did before; only this list leaves them out.

Found in the browser and fixed: the primary button filled the panel's width (now `btn-primary--auto`), and the section's 16rem minimum height left a gap under the Collector block (a `section-block--compact` modifier). The badge uses the locked caption role (13/18 px).

Tests in `admin-report-drill.test.ts` and `report-drill.test.tsx`; one more in `reports-table.test.tsx` (the Sheet starts empty for the next report). Checked in a browser against the real API: a report row opened its drill, the Private jersey was left out, earlier reports showed open and dismissed, and closing from the drill moved the count from 2 to 1 on the menu button, the chip and the place menu.

Changed 2026-12-02 after the self-delete fix (#591): a report whose reported Collector deleted their account answers `reported: null` and no jerseys, with earlier reports still listed; the drill says "This collector deleted their account." and names either side "Deleted collector".

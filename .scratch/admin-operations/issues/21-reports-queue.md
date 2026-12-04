# 21 · Staff sees every report and can close it

Status: merged on development 2026-12-04
Blocked by: none
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/moderation/**, apps/api/src/admin/admin.module.ts, apps/api/src/admin/admin-reports.controller.ts, apps/api/src/app.module.ts, apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**, apps/admin/src/**/*.test.ts*, apps/admin/src/styles/admin.css, apps/api/tests/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 33, 34

## What to build
A Report queue, end to end. The existing `moderation_report` row gains a status (`open`, `actioned`, `dismissed`), the closing Staff, the closing time and a note. A paged admin read, a close route, and a Reports chip under User Data in Admin.

## Acceptance criteria
- [x] `GET /v1/admin/reports` answers newest first, `limit` and `offset` in, `rows` and `total` out, filterable by status (default `open`). A row has reporter, reported Collector, reason, whether it came from a Conversation, status, and who closed it and when.
- [x] `POST /v1/admin/reports/:id/close` with `{ outcome: "actioned" | "dismissed", note }` closes an open report. The note is required, up to 500 characters. Closing a closed report is 409 with a sentence, as a decided Vision improve is (ticket 07).
- [x] A close writes a `report.closed` audit record (target type `report`) in the same transaction, with status before and after and the note as reason.
- [x] Every existing report reads as `open` after the migration.
- [x] Admin: a Reports chip under User Data with the shared table and pager; a Close action opens a Sheet with outcome and note; the row leaves the Open view when closed.
- [x] 401 without a session and 403 for a Collector on both routes; 400 for a bad body or filter.

## Seams
`packages/api-contract` `/v1` over HTTP against a real Postgres; Admin behaviour tests against a fake API. The first commit is the failing test that shows a report cannot be read by Staff.

## Notes
- Moderation owns reports (spec, Module ownership). The admin controller calls the moderation service; it does not write the row itself.
- `CONTEXT.md` says the audit log is "not built"; this ticket corrects that line while it adds the Report term's states.
- Status label for report state is a gap in `docs/design-system.md`; flag it, use plain text.

## State 2026-12-02

Built. Migration 0071 adds `status` (`open`, `actioned`, `dismissed`, default `open`), `closed_by`, `closed_at` and `note` to `moderation_report`, a check that an open report has none of the three and a closed one has all, and an index on status and time. `closed_by` has no foreign key, as in the audit log.

The moderation service owns the read and the close; `AdminReportsController` only checks input. The close updates only an open row, so of two closes one wins and the other gets 409 ("This report is already dismissed."). The `report.closed` record is written in the same transaction, with the status before and after and the note as reason. A Collector's own report routes are unchanged.

Admin: a Reports chip under User Data with a Status select (Open by default, in the address as `report_status`), the shared pager, and a Close Sheet with Actioned or Dismissed and a required note. After a close the table reads again; a refused close keeps the Sheet open with the answer and the note. A row opens the reported Collector. The Audit table knows "Report closed" and the Report target.

Found while checking in a browser: the Sheet's input rule also styled radio buttons as 44 px text fields. A `field-choices` rule fixes it for this Sheet.

Not covered: the report drill and the open count (ticket 23). Status label for report state and the radio choice are not in `docs/design-system.md`. Two open rows from the same reporter have the same Close button name.

Tests in `admin-reports.test.ts` and `reports-table.test.tsx`. Checked in a browser against the real API: three reports filed through the Collector route, one closed as dismissed, shown under Dismissed with who and the note, and in the Audit table. Migration 0071 run twice on a copy of development, which has no reports.

Changed 2026-12-02 after the self-delete fix (#591, migration 0070): a report stays when either Collector deletes their account, so the queue left-joins both and answers `email` and `handle` as null; Admin shows "Deleted collector" and no link. This ticket's migration moved from 0070 to 0071 so it runs after the fix.

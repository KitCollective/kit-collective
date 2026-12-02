# 21 · Staff sees every report and can close it

Status: draft
Blocked by: none
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/moderation/**, apps/api/src/admin/admin.module.ts, apps/api/src/app.module.ts, apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/pages/**, apps/admin/src/components/**, apps/admin/src/**/*.test.ts*, apps/api/tests/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 33, 34

## What to build
A Report queue, end to end. The existing `moderation_report` row gains a status (`open`, `actioned`, `dismissed`), the closing Staff, the closing time and a note. A paged admin read, a close route, and a Reports chip under User Data in Admin.

## Acceptance criteria
- [ ] `GET /v1/admin/reports` answers newest first, `limit` and `offset` in, `rows` and `total` out, filterable by status (default `open`). A row has reporter, reported Collector, reason, whether it came from a Conversation, status, and who closed it and when.
- [ ] `POST /v1/admin/reports/:id/close` with `{ outcome: "actioned" | "dismissed", note }` closes an open report. The note is required, up to 500 characters. Closing a closed report is 409 with a sentence, as a decided Vision improve is (ticket 07).
- [ ] A close writes a `report.closed` audit record (target type `report`) in the same transaction, with status before and after and the note as reason.
- [ ] Every existing report reads as `open` after the migration.
- [ ] Admin: a Reports chip under User Data with the shared table and pager; a Close action opens a Sheet with outcome and note; the row leaves the Open view when closed.
- [ ] 401 without a session and 403 for a Collector on both routes; 400 for a bad body or filter.

## Seams
`packages/api-contract` `/v1` over HTTP against a real Postgres; Admin behaviour tests against a fake API. The first commit is the failing test that shows a report cannot be read by Staff.

## Notes
- Moderation owns reports (spec, Module ownership). The admin controller calls the moderation service; it does not write the row itself.
- `CONTEXT.md` says the audit log is "not built"; this ticket corrects that line while it adds the Report term's states.
- Status label for report state is a gap in `docs/design-system.md`; flag it, use plain text.

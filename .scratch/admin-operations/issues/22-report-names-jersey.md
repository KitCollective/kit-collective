# 22 · A report filed from a jersey names that jersey

Status: merged on development 2026-12-04
Blocked by: 21
write-scope: packages/db/**, packages/api-contract/src/**, apps/api/src/moderation/**, apps/api/tests/**, apps/mobile/src/api/moderation.ts, apps/mobile/src/search/moderation-sheet.tsx, apps/mobile/src/search/browse-view-model.ts, apps/mobile/app/(tabs)/search/[jerseyId].tsx, apps/mobile/app/(tabs)/search/peer/[handle].tsx, apps/mobile/tests/**, apps/mobile/src/**/*.test.ts*, apps/admin/src/pages/**, apps/admin/src/components/**, .scratch/admin-operations/**
Stories: 33a

## What to build
`moderation_report` gains a nullable `user_jersey_id`. The peer report body takes an optional `userJerseyId`. The app sends it when the report is filed from a foreign UserJersey detail. The Reports table shows the jersey.

## Acceptance criteria
- [x] A report from a foreign UserJersey detail stores that jersey. A report from a profile or a Conversation stores none, as today.
- [x] A `userJerseyId` that is not the reported Collector's, or that the reporter cannot see (Private, or later Hidden by Staff), is 400 and stores nothing.
- [x] The jersey column has no foreign key that blocks a Take-down; a report on a jersey that is gone reads as "Jersey removed".
- [x] The Reports table shows the jersey's photo and club, season and type, and links to the Collector jersey drill.
- [x] An older app that sends no `userJerseyId` still files a report.

## Seams
HTTP against a real Postgres for the API; the app's report call tested with a fake fetch, as `apps/mobile` tests do today.

## Notes
- This is the only app change in Milestone 3 besides 26 and 29. No new app text: the sheet is the same.

## State 2026-12-02

Built on 24 (#590), so the report chain stays one line. Migration 0072 adds `moderation_report.user_jersey_id`, nullable and without a foreign key, so a Take-down or an owner's delete leaves the report.

API: `POST /v1/moderation/peers/:peerId/report` takes an optional `userJerseyId`. The jersey must be the reported Collector's and not Private, or the answer is 400 and nothing is stored; a body that does not fit the contract is now 400 too, not 500. The Conversation report route takes no jersey. Moderation stores only the id; the admin module names it (`AdminCollectionService.nameReportJerseys`: club or national team, season, type, first photo) for the queue, a close and the report drill. A jersey that is gone answers `row: null`.

App: the foreign jersey detail's More sheet sends the jersey with Rapportér; the Peer profile sends none. `userJerseyId` is a required prop of `ModerationSheet`, so every screen that opens it decides, and the body is `reportPeerBody` in the browse view model. No new app text.

Admin: the From column shows a thumbnail and "FC Copenhagen · 2024/25 · away", which opens the Collector jersey drill; a removed one reads "Jersey removed". The report drill's From shows the same and opens it.

Not covered: Hidden by Staff (ticket 25) is not yet among the jerseys a report may name. The app screens themselves are not rendered in tests; the type and `reportPeerBody` carry the choice.

Tests in `report-names-jersey.test.ts`, `report-peer-jersey.test.ts` (app), `reports-table.test.tsx` and `report-drill.test.tsx`. Checked in a browser against the real API: a report filed with the jersey showed it with club, season and type, a profile report showed Profile, and the jersey opened its drill. Migrations 0070 to 0072 run twice on a copy of development.

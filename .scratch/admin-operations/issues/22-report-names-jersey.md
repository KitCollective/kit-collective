# 22 · A report filed from a jersey names that jersey

Status: draft
Blocked by: 21
write-scope: packages/db/**, packages/api-contract/src/**, apps/api/src/moderation/**, apps/api/tests/**, apps/mobile/src/api/moderation.ts, apps/mobile/src/search/moderation-sheet.tsx, apps/mobile/app/(tabs)/search/[jerseyId].tsx, apps/mobile/src/**/*.test.ts*, apps/admin/src/pages/**, apps/admin/src/components/**, .scratch/admin-operations/**
Stories: 33a

## What to build
`moderation_report` gains a nullable `user_jersey_id`. The peer report body takes an optional `userJerseyId`. The app sends it when the report is filed from a foreign UserJersey detail. The Reports table shows the jersey.

## Acceptance criteria
- [ ] A report from a foreign UserJersey detail stores that jersey. A report from a profile or a Conversation stores none, as today.
- [ ] A `userJerseyId` that is not the reported Collector's, or that the reporter cannot see (Private, or later Hidden by Staff), is 400 and stores nothing.
- [ ] The jersey column has no foreign key that blocks a Take-down; a report on a jersey that is gone reads as "Jersey removed".
- [ ] The Reports table shows the jersey's photo and club, season and type, and links to the Collector jersey drill.
- [ ] An older app that sends no `userJerseyId` still files a report.

## Seams
HTTP against a real Postgres for the API; the app's report call tested with a fake fetch, as `apps/mobile` tests do today.

## Notes
- This is the only app change in Milestone 3 besides 26 and 29. No new app text: the sheet is the same.

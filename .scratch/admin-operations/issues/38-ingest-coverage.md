# 38 · Staff sees master-data coverage per club and starts a job from it

Status: built
Blocked by: 34, 36
write-scope: packages/ingest/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 54

## What to build
A Coverage view on the Ingest page: per club or national team, the kits found at the source, the kits ingested and the kits with an image, filterable by status, country, competition and season range. A row can start a job for that club.

## Acceptance criteria
- [ ] `GET /v1/admin/ingest/coverage` answers the same rows as the signed API's club overview, filterable by status (missing, failed, complete), kind, country, competition and season range, paged.
- [ ] `GET /v1/admin/ingest/coverage/:orgId` answers one club's seasons with the same three counts.
- [ ] Admin: a Coverage view beside Jobs and Issues; a row opens the club's seasons; "Start job" on a row opens 36's Sheet with that club picked.
- [ ] What "complete" means is the glossary's (spec, Settings table); the view says it in one line.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- Coverage is computed live (ADR-0072); if the view is slow on the development database, say so in the PR rather than adding a cache here.

## State 2026-12-04

Built on 37 (#637).

API: `GET /v1/admin/ingest/coverage` (`status` missing, failed or complete; `kind`; `country` as ISO; `competition`; `seasonFrom`, `seasonTo`; `limit`, `offset`) answers rows and the total, and `GET /v1/admin/ingest/coverage/:id` one club's or national team's seasons. Both use the signed API's own overview reads. Each row says kits found (matched kit pages at the source), kits ingested (pages linked to a kit), kits with an image (a fetched `kit_image` or a `kit_photo`), kits in master data, failed and waiting pages, last fetch and the seasons still missing. An unknown season is 400 ("write it as 2010/11"); the signed overview ignores it silently, and still does.

Read: `clubsOverviewPage` gets its total from a `count(*) OVER ()` column added to the overview's query, and reads it from the first row when a page is past the end; the signed API's `clubsOverview` maps the same rows without it, so its answer is unchanged (a test checks its keys). Image counts are two small reads of their own (`kitsWithImageByOrganization`, `kitsWithImageBySeason`), not a change to the signed overview.

Admin: a Coverage view beside Jobs and Issues, with Coverage, Kind and Country filters in the address and one line saying what complete means. A row opens `/ingest/coverage/:id` with the seasons, their counts and competitions. "Start job" on a row, and on the seasons page, opens 36's Sheet with that club already picked (`StartIngestJobSheet` takes a `preset`); a started job shows at the top of Jobs.

"Complete" is the code's meaning (every kit page found at the source is linked to a kit); the glossary has no entry yet, though the spec's Settings table says it is defined there. Flagged.

Tests: `apps/api/tests/admin-ingest-coverage.test.ts` (6) and `apps/admin/src/pages/ingest-coverage.test.tsx` (6). 22 mutations caught; one more (dropping the unknown-organization check) does not compile, and the test still asks for 404.

# 38 · Staff sees master-data coverage per club and starts a job from it

Status: draft
Blocked by: 34, 36
write-scope: packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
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

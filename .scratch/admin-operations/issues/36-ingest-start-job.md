# 36 · Staff starts an ingest job for a club or a scope

Status: draft
Blocked by: 34
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 50, 53

## What to build
"Start job" on the Ingest page: Staff picks one or more clubs or national teams, or a season range, sees how many pages and credits the job would take, and starts it. Starting is audited.

## Acceptance criteria
- [ ] `POST /v1/admin/ingest/jobs` with `{ scope, mode, maxCredits?, dryRun? }` creates a job through the same service as the signed API, with the Staff account as who requested it. A dry run answers pages and credits without creating a job.
- [ ] A start that would pass the job's cap or the month's remaining budget is refused with a sentence that names the numbers, and creates nothing.
- [ ] A real start writes an `ingest_job.started` audit record (target type `ingest_job`) with the scope, mode and cap, in the same transaction as the job.
- [ ] Admin: a Sheet on the Ingest page picks clubs or national teams (search by name) or a season range, shows the dry run's pages and credits beside the remaining budget, and starts the job; the new job shows in the table.
- [ ] A start with no scope, an unknown club or a bad range is 400; 401 and 403 as on the other routes.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres with a fake fetcher (nothing calls Firecrawl); Admin behaviour tests against a fake API.

## Notes
- Milestone 6 gives starting jobs to the owner role only. Until then every Staff account can start one.
- The signed API takes a callback URL; Admin does not.

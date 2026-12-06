# 36 · Staff starts an ingest job for a club or a scope

Status: built
Blocked by: 34
write-scope: packages/domain/src/**, packages/ingest/src/**, apps/api/src/audit/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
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

## State 2026-12-04

Built on 35 (#634).

API: `GET /v1/admin/ingest/organizations?q=` finds clubs and national teams by name (the same name rule as the coverage overview, LIKE wildcards escaped, at most 20). `POST /v1/admin/ingest/jobs` with `{ scope, mode, maxCredits?, dryRun? }` takes a `clubs` scope (1 to 50 organizations, optional season bounds) or a `season_range` (from and to, optional organizations); the signed API's single-URL scopes are not offered. A dry run answers pages, credits, the cap, the month's remaining credits and a refusal sentence or null (200) and creates nothing. A start answers the new job (201).

Limits: the same `createIngestJob` as the signed API, with `requestedBy` set to the Staff account and a new optional `alongside` that runs in the job's transaction after the job and its pages are written. Admin checks there that the estimate passes neither the job's cap ("This job needs 2 credits; its cap is 1.") nor the month's remaining budget ("This job needs 2 credits; 1 remain this month."), answering 422 and rolling back, and otherwise writes the `ingest_job.started` record (target type `ingest_job`; scope kind, organizations, season bounds, mode, cap, pages, credits). A scope with no page waiting is 400, as on the signed API.

Admin: "Start job" on the Ingest page opens a Sheet: Clubs or national teams (search by name, add, remove) or a Season range, optional seasons and credit cap, "Check pages and credits", and Start, which is enabled only after a check that found nothing in the way and is checked again when anything changes. A refused start keeps the Sheet open with the API's sentence. A started job shows at the top of the list. Jobs started from Admin show the Staff account's e-mail as who asked.

Tests: `apps/api/tests/admin-ingest-start.test.ts` (6) and `apps/admin/src/pages/ingest-start.test.tsx` (5). 18 mutations, all caught.

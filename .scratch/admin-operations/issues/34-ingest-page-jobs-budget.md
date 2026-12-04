# 34 · Staff sees the ingest jobs and the budget in Admin

Status: built
Blocked by: none
write-scope: packages/domain/src/**, packages/db/src/**, packages/ingest/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/src/app.module.ts, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 49, 53, 55

## What to build
An Ingest place in Admin, beside Master Data and User Data, that lists the FKA ingest jobs and shows the credit budget. Admin reads them through `/v1/admin/ingest`, which calls the same Ingest service as the signed machine API; the signed API does not change.

## Acceptance criteria
- [ ] `GET /v1/admin/ingest/jobs` answers newest first, filterable by status, paged (`rows`, `total`). A row has the scope in words, mode, status and its reason, items by state, credits used, the job's credit cap, who requested it and when.
- [ ] `GET /v1/admin/ingest/budget` answers the month's budget, credits used and what remains.
- [ ] Both routes are 401 without a session and 403 for a Collector, and call the Ingest service's own reads: no second query for the same rows.
- [ ] Admin: an Ingest place in the shell's place menu. The page shows the remaining budget above a jobs table with a status filter and the shared pager; an empty and a failed state are told apart.
- [ ] The signed `/v1/ingest` API answers exactly as before: its existing tests pass unchanged.
- [ ] Reading writes no audit record.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres with ingest jobs in several states; Admin behaviour tests against a fake API.

## Notes
- Ingest owns jobs (spec, Module ownership); the admin controller only checks input and calls the service.
- ADR-0072 (the Postgres ingest queue) still says "proposed" though its code is on `development`. Flag it to Nicklas; this ticket does not change it.
- The place's name and its spot in the menu are a gap in `docs/design-system.md` until Milestone 9's shell; flag it and use "Ingest".

## State 2026-12-04

Built on 628's ticket files.

The job, item, scope and mode lists moved from `@kit/db` to `@kit/domain` (`ingest.ts`) so the contract can name them; `@kit/db` exports the same names, so nothing that imported them changes.

Read: `listIngestJobsPage` in `packages/ingest/src/jobs.ts` uses the signed API's own job select with `requested_by` added, and a count for `total`; the signed API's `listIngestJobs` and its answer are unchanged. `IngestService.adminJobs` and `adminBudget` shape them to `packages/api-contract/src/admin/ingest.ts`; the budget is the same `creditBudget` read the signed API answers. `IngestModule` exports the service, and `AdminIngestController` (`GET /v1/admin/ingest/jobs` with `status`, `limit`, `offset`; `GET /v1/admin/ingest/budget`) only checks input and calls it.

Admin: Ingest is a third place in the shell's place menu (`/ingest`). `IngestPage` shows remaining, used and monthly credits and active jobs above the jobs table (created, scope in words, status with its reason, pages by state, credits against the cap, who asked), a status filter in the address and the shared pager. "No budget set" when the env has none. `auth-ops.test.ts` asserted exactly two places; it now names the three, and still asserts Auth ops and Vision are not places of their own.

Tests: `apps/api/tests/admin-ingest-jobs.test.ts` (6: guards and a bad filter, order and fields, paging and filter, budget with and without the env, the signed API unchanged, no audit record) and `apps/admin/src/pages/ingest-page.test.tsx` (7). 15 mutations, all caught.

Flagged: the place's name and spot are a gap in `docs/design-system.md` until Milestone 9; ADR-0072 still reads "proposed".

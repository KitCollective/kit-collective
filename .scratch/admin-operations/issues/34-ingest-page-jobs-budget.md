# 34 · Staff sees the ingest jobs and the budget in Admin

Status: draft
Blocked by: none
write-scope: packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/src/app.module.ts, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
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

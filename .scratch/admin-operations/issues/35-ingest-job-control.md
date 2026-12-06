# 35 · Staff pauses, resumes, cancels and retries an ingest job

Status: built
Blocked by: 34
write-scope: packages/domain/src/**, packages/ingest/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 51

## What to build
A job page in Admin with the job's items by state and the four controls. Each control goes through a Sheet and is audited.

## Acceptance criteria
- [ ] `GET /v1/admin/ingest/jobs/:id` answers the job, and `GET /v1/admin/ingest/jobs/:id/items` its items paged and filterable by state, each with its source URL and its last error.
- [ ] `POST /v1/admin/ingest/jobs/:id/{pause|resume|cancel|retry}` runs the same control as the signed API. A control the job's state does not allow is 409 with a sentence; an unknown job is 404.
- [ ] Each control writes an audit record (`ingest_job.paused`, `ingest_job.resumed`, `ingest_job.cancelled`, `ingest_job.retried`, target type `ingest_job`) with the status before and after, in the same transaction as the change. A refused control writes nothing.
- [ ] Admin: a row in the jobs table opens the job page; only the controls the status allows are offered; each opens a Sheet that says what happens; the page shows the new status after.
- [ ] The Audit table names the four actions and links the job.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- The signed API's controls are idempotent by key; the Admin route has no key and answers 409 on a second, refused press instead.

## State 2026-12-04

Built on 34 (#629).

API: `GET /v1/admin/ingest/jobs/:id`, `GET /v1/admin/ingest/jobs/:id/items` (`status`, `limit`, `offset`; newest change first, each page with its URL, state, attempts and last error code) and `POST /v1/admin/ingest/jobs/:id/{pause|resume|cancel|retry}`, which answers the job after the change.

Controls: `controlIngestJob` in `packages/ingest/src/jobs.ts` takes an optional `alongside`, called in its own transaction with the status before and after (and the pages queued again on a retry) just before it commits. The signed API passes none and answers as before. Admin's `IngestService.adminControl` uses it to refuse a control the status does not allow (pause from queued or running; resume from paused; cancel from any state that is not finished; retry from completed, failed or cancelled) with 409 and a sentence, which rolls the control back, and otherwise writes the `ingest_job.paused|resumed|cancelled|retried` record (target type `ingest_job`, status before and after, `requeued` on a retry) on the same connection through `recordStaffActionOnConnection`. The ingest package refuses a pause on a finished job itself; the Admin list adds that a paused job is not paused again and a finished job is not cancelled.

Admin: an ingest job's row opens `/ingest/jobs/:id`: the job's status and reason, mode, credits, who asked, created, pages by state, the controls its status allows (each through a Sheet that says what happens; a refusal keeps the Sheet open with the API's sentence), and the pages table with a state filter in the address. The Audit table names the four actions and links the job.

Tests: `apps/api/tests/admin-ingest-job-control.test.ts` (6) and `apps/admin/src/pages/ingest-job-page.test.tsx` (7). 20 mutations caught; one more (allowing pause from completed in the Admin list) is equivalent, because the ingest package refuses it first.

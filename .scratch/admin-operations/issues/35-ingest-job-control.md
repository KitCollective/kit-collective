# 35 · Staff pauses, resumes, cancels and retries an ingest job

Status: draft
Blocked by: 34
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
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

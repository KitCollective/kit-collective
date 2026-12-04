# 37 · Staff works through the ingest issues

Status: draft
Blocked by: 34
write-scope: packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
Stories: 52

## What to build
An Issues view on the Ingest page: every open ingest issue with its reason, stage and source page, and Resolve with a written resolution. Resolving is audited.

## Acceptance criteria
- [ ] `GET /v1/admin/ingest/issues` answers open issues by default, filterable by code, severity, stage and open or resolved, paged, with the count per code. A row has the code in words, severity, stage, the source URL and the message.
- [ ] `POST /v1/admin/ingest/issues/:id/resolve` with `{ resolution }` (required, up to 500 characters) resolves an open issue through the same service as the signed API. A resolved or unknown issue is 404.
- [ ] A resolve writes an `ingest_issue.resolved` audit record (target type `ingest_issue`) with the code and the resolution as reason, in the same transaction.
- [ ] An `unmapped_team` or `unmapped_organization` issue can be resolved by picking the club or national team it means; that writes the mapping, as the signed API does.
- [ ] Admin: an Issues view beside Jobs, with the code filter showing each code's count; Resolve opens a Sheet with the resolution and, for an unmapped team, a club picker; the row leaves the Open view.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres with issues of several codes; Admin behaviour tests against a fake API.

## Notes
- Competition and manufacturer values are mapped on the Mappings page (39, 40), not issue by issue.

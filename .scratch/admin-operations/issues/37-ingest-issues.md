# 37 · Staff works through the ingest issues

Status: built
Blocked by: 34
write-scope: packages/domain/src/**, packages/db/src/**, packages/ingest/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, .scratch/admin-operations/**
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

## State 2026-12-04

Built on 36 (#635).

The issue stages and severities moved to `@kit/domain` beside the job lists; `@kit/db` re-exports the stages.

API: `GET /v1/admin/ingest/issues` (`code`, `severity`, `stage`, `open` = true by default, `limit`, `offset`) answers rows (reason in words from the ingest package's code list, severity, stage, message, source page, occurrences, times, the FKA team for an unmapped team issue, who resolved it and how), the total, and the open count per code. Open issues sort by last seen, resolved ones by when they were resolved. `listIssuesPage` and `openIssueCounts` in `packages/ingest/src/overview.ts`; the signed API's `listIssues` and its answer are unchanged.

Resolve: `POST /v1/admin/ingest/issues/:id/resolve` with `{ resolution, organizationId? }` (204). One `inTransaction` locks the open issue (404 when it is unknown or resolved), runs the ingest package's own `resolveIssue` with the Staff account as resolver, and writes `ingest_issue.resolved` (target type `ingest_issue`, the code before, the resolution as reason). With `organizationId` on an unmapped team issue whose details carry `fkaTeamId`, the same call writes the `external_ref` (`fka`, `organization`) the next run maps by; on an issue without a team, or for an organization that does not exist, it is 400. A failed audit write rolls back the resolve and the mapping.

Admin: Jobs and Issues are views on the Ingest page (`view=issues` in the address). The Issues view filters Open or Resolved, reason (with each reason's open count), severity and stage, all in the address. Resolve on an open row opens a Sheet with the issue, a required resolution and, for an unmapped team, a club search to map it; the row leaves the Open view. The name search is shared with Start job (`use-organization-search.ts`).

Tests: `apps/api/tests/admin-ingest-issues.test.ts` (7) and `apps/admin/src/pages/ingest-issues.test.tsx` (8). 23 mutations caught; one more (dropping the team check) does not compile, and the test still asks for 400.

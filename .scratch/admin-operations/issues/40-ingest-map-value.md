# 40 · Staff maps a source value, and the pages it blocked are parsed again

Status: draft
Blocked by: 39
write-scope: packages/db/**, packages/domain/src/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, packages/ingest/src/**, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 55b, 55c, 55d

## What to build
Map on a Mappings row: pick what the value means, among only the meanings its kind allows, or mark it dropped. Saving closes the issues waiting on that value, sends their pages to be parsed again, and a brand or sponsor value becomes an alias on that record. Mapping is audited.

## Acceptance criteria
- [ ] `PUT /v1/admin/ingest/mappings` with `{ kind, value, target }` offers only targets of that kind: a competition for a competition value, a brand for a manufacturer value, a sponsor for a sponsor value, or dropped. A target of the wrong kind is 400.
- [ ] Saving resolves every open issue that names that value and queues a reparse of their pages, in one transaction with the mapping; the answer says how many.
- [ ] A manufacturer or sponsor value mapped to a brand or sponsor is written as an alias of that record and shows on it.
- [ ] Saving writes an `ingest_mapping.saved` audit record (target type `ingest_mapping`) with the value, before and after.
- [ ] Changing a mapping that is already set is allowed and audited; it does not reopen resolved issues.
- [ ] Admin: Map on a row opens a Sheet with a search over the allowed targets and Dropped; after saving, the row moves to Mapped or Dropped and says how many pages are queued.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres with a fake fetcher; Admin behaviour tests against a fake API.

## Notes
- Reparse reads the archived raw page (ADR-0072); it costs no credits.

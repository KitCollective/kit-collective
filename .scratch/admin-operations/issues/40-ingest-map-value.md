# 40 · Staff maps a source value, and the pages it blocked are parsed again

Status: built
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

## State 2026-12-04

Built on 39 (#641).

API: `PUT /v1/admin/ingest/mappings` with `{ kind, key, target }`, where `key` is the value's key from the Mappings list (its FKA id, or `name:` and the lower-case name) and `target` is `{ type: "map", id }` or `{ type: "dropped" }`. `GET /v1/admin/ingest/mapping-targets?kind=&q=` finds competitions by name and manufacturers by label, at most 20. Both are Staff only.

One transaction (`IngestService.adminSaveMapping`):
- the target must exist in its kind's table, else 400 and nothing changes;
- the mapping is upserted in `external_ref`, mapped or dropped;
- every open `unmapped_<kind>` issue whose key is the value is resolved by the Staff member ("Mapped in Admin" or "Dropped in Admin"); an issue of the other kind with the same id is left;
- the issues' pages are queued as one `reparse` job (`createIngestJobIn`, split at 5000 URLs) from their archived copy, so no credits; a page with no archived copy waits for the next fetch;
- a manufacturer mapped to a target gets the source name as a `mul` alias (source `admin`), once;
- an `ingest_mapping.saved` audit record (target `ingest_mapping`, the `external_ref` id) with before and after, the counts included.
The answer is `{ issuesResolved, pagesQueued, jobId }`. Changing a set mapping is allowed and audited and reopens nothing.

Ingest: the resolver reads a mapping by FKA id, then by `name:` key, before its name fallback; the validator raises no `unmapped_*` warning for a dropped value. The old issue-resolve mapping now clears `dropped` when it maps a value staff dropped earlier.

Admin: Map (Change on Mapped and Dropped) on each Mappings row opens a Sheet: a search over the allowed targets of the value's kind, or Drop it. After saving, a notice says how many issues were resolved and pages queued, and the list is read again.

Not as written:
- The body names the value `key`, not `value`: it is the key the list gives, so a value without an FKA id has one.
- Sponsors are left out, as in 39: none raise an issue.
- The alias is stored on the manufacturer but Admin has no manufacturer page to show it on yet.

Tests: `apps/api/tests/admin-ingest-map-value.test.ts` (9), `apps/admin/src/pages/ingest-mappings.test.tsx` (11, 5 new), `packages/ingest/tests/unit.test.ts` (dropped values raise no warning). 22 mutations, all caught.

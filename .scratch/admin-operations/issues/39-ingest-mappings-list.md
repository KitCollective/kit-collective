# 39 · Staff sees every source value and what it means

Status: built
Blocked by: 37
write-scope: packages/db/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, packages/ingest/src/**, apps/api/src/ingest/**, apps/api/src/admin/**, apps/api/tests/**, apps/admin/src/**, CONTEXT.md, .scratch/admin-operations/**
Stories: 55a

## What to build
A Mappings view on the Ingest page: every competition, manufacturer, sponsor and Kit type value the source carries, with what it maps to, in the views Unmapped, Mapped and Dropped, sorted by how many source pages carry the value. Read only.

## Acceptance criteria
- [ ] A dropped value is stored as a mapping marked dropped (decided 2026-12-04), not in a list of its own; a migration adds that mark where a mapping is stored.
- [ ] `GET /v1/admin/ingest/mappings` answers rows of kind, source value, page count and what it maps to (an id with its name, dropped, or nothing), filterable by kind and view, newest unmapped first by page count, paged.
- [ ] Unmapped values come from the open `unmapped_competition` and `unmapped_manufacturer` issues and the source pages behind them; mapped ones from the stored mappings; Kit type values from the parser's own table, shown read only.
- [ ] Admin: a Mappings view beside Jobs, Issues and Coverage, with the three views and a kind filter.

## Seams
`/v1/admin/ingest` over HTTP against a real Postgres with pages and issues that carry repeated values; Admin behaviour tests against a fake API.

## Notes
- `CONTEXT.md` gains **Mapping** (a source value and what it means, or dropped) with this ticket.
- Milestone 8, story 79 (map a value once) is met by 39 and 40; note it in the README when built.

## State 2026-12-04

Built on 38 (#638).

Migration 0075: `external_ref` gains `dropped` (default false), `internal_id` may be null, and a check says a mapping is dropped exactly when it has no internal id. Runs on all migrations and a second time on top of itself; the 25 mappings the migrations already seed stay valid. The ingest resolver reads a dropped mapping as no match and falls back to the name, so nothing it does changes until 40.

Read: `listMappings` in `packages/ingest/src/overview.ts`. A value's key is its FKA id, or `name:` and the lower-case name when the page gives none. Unmapped: an open `unmapped_competition` or `unmapped_manufacturer` issue names it and no mapping is stored. Mapped and Dropped: the stored `fka` mappings of those kinds, with what each means (the competition's name, the manufacturer's label). Pages are the distinct source pages of every issue, open or resolved, that names the value; a stored mapping no issue named has none. Most pages first, then name.

API: `GET /v1/admin/ingest/mappings` (`view` unmapped by default, mapped or dropped; `kind` competition or manufacturer; `limit`, `offset`).

Admin: a Mappings view on the Ingest page with Unmapped, Mapped and Dropped and a Kind filter in the address. Read only.

Not as written: the ticket names sponsor and Kit type values too. Sponsors never raise an issue (the promoter matches or makes them), so none waits on a mapping; and the parser keeps only the classified Kit type, not the source's label, so there is no table of Kit type values to show. Both are left out and flagged; 40 maps competitions and manufacturers.

Tests: `apps/api/tests/admin-ingest-mappings.test.ts` (8, including the migration's check) and `apps/admin/src/pages/ingest-mappings.test.tsx` (6). 16 mutations, all caught.

# 39 · Staff sees every source value and what it means

Status: draft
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

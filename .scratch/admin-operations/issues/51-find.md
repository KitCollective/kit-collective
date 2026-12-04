# 51 · Find (⌘K) reaches any Collector, jersey, report, team, kit, player or place

Status: draft
Blocked by: 41
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/catalog/**
Stories: 88

## What to build
The command palette from the lock: `⌘K` or the Find field opens it; results grouped as Places, Collectors, Jerseys, Reports, Teams, Kits, Players, at most five each, each with its identity cell; `↵` opens the record.

## Acceptance criteria
- [ ] `GET /v1/admin/find?q=` answers the groups in one call, Staff only (401, 403), at least two characters (400).
- [ ] Places match by name on the client; records come from the API.
- [ ] Arrow keys move across groups; `esc` closes; no match says the term.
- [ ] Reading writes no audit record.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/find` over HTTP against a real Postgres with one record of each kind; Admin behaviour tests against a fake API.

## Notes
- Flags (lock: Admin 2.0 · 5, Flag, 2026-12-04): a result that carries a country shows its flag beside the name, with the Flag component from ticket 47.

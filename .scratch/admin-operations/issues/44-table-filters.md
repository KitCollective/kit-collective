# 44 · Filter any column and see how many rows each value has

Status: draft
Blocked by: 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**
Stories: 89 (filter counts), 90

## What to build
Per-column filters on the data table: multi-select values with the row count beside each, one token per active filter, Clear all. The API answers the counts for the current search and the other filters. First on Collectors (plan, plan source, country, state), so the demo's "Collectors filtered to trials and sorted by join date" holds.

## Acceptance criteria
- [ ] `GET /v1/admin/users` takes repeated filter params and answers `facets`: for each filterable column, each value with its count under the current search and the other filters.
- [ ] Values within a filter are OR; filters are AND; counts update as filters change.
- [ ] A token shows the column, the chosen values and remove; clicking the values reopens the list; Clear all appears with two or more.
- [ ] Filters are in the address and survive a reload.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/users` over HTTP against a real Postgres with Collectors across plans and countries; Admin behaviour tests against a fake API.

## Notes
- Other lists gain filters with counts in their own tickets (45 to 49), each adding `facets` to its endpoint.

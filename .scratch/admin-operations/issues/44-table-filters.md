# 44 · Filter any column and see how many rows each value has

Status: built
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

## State 2026-12-04

Built on 43 (#658).

API: `/v1/admin/collectors` (not `/v1/admin/users`) takes repeatable `plan` (a live plan's source, or `none`), `country` (a country id, or `none`) and `role` (`user`, `admin`). Values within one filter are OR, filters are AND, and the search and view apply too. It answers `facets`: for each filter, each value with its count under the search, the view and the other filters (a filter's own counts ignore it), `none` last, a country with its label (English first, then Danish). An unknown value is 400.

Admin: the data table gains filters: a Filter button lists the filters, a filter lists its values with counts as checkboxes, a token per active filter shows the field and the chosen values (clicking them reopens the list, × removes it), and Clear all appears with two or more. A list closes on Esc or a click outside. Collectors filters by Plan, Country and Role, kept in the address (comma separated) and dropped when a value is unknown; any change returns to page one.

Not as written:
- The ticket named plan, plan source, country and state. Plan and its source are one filter (the source, or none); state is the view switch (All, On a plan, Suspended). Role is the third filter.

Tests: `apps/api/tests/admin-collectors-table.test.ts` (3 more), `apps/admin/src/pages/collectors-table.test.tsx` (4 more); the other fakes gain `facets`. 15 mutations, all caught.

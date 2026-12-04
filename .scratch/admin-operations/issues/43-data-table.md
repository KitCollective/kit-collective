# 43 · Every list is the same data table, starting with Collectors

Status: built
Blocked by: 41, 42
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**
Stories: 89, 90 (without filter counts), 91, 92, 93

## What to build
Build the lock's Data table once (search with highlighted match, sortable header, hidden columns, density, footer with matched and total, keyboard, row menu, identity cells) and move the Collectors list onto it. The API answers search, sort and the totals for that list.

## Acceptance criteria
- [ ] `GET /v1/admin/users` takes `q`, `sort` and `direction` and answers `total` and the unfiltered `totalAll`; a bad sort is 400.
- [ ] The Collectors table shows the person identity cell (avatar or initials, handle over e-mail), plan as a status pill, joined date in mono, UserJersey count as a number.
- [ ] Search highlights the match; sort cycles ascending, descending, unsorted on the header; search, sort and the view switch (All, On a plan, Suspended) combine and live in the address; any change returns to page one.
- [ ] Footer: "1–25 of N · filtered from M". Columns can be hidden except the identity column, and hiding the sorted column clears the sort. Density switches 56/46 px.
- [ ] Keyboard: `/` focuses the search, `↑ ↓` move between rows, `↵` opens. A row's actions sit in its trailing menu, destructive last, an unavailable one disabled with its reason.
- [ ] Loading keeps the header with rows dimmed; empty, no-match (with Clear search) and error (with Retry) are told apart.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
`/v1/admin/users` over HTTP against a real Postgres; Admin behaviour tests against a fake API.

## Notes
- Filters with counts per value are ticket 44.

## State 2026-12-04

Built on 42 (#654).

API: the Collectors list is `/v1/admin/collectors` (the ticket said `/v1/admin/users`; that route does not exist). It now takes `view` (all, plan, suspended), `sort` (joined, jerseys, email) and `direction`, searches e-mail and handle, and answers `total` (matching search and view), `totalAll` (every Collector) and `views` (the matching count in each view). A row gains its handle, its plan (the source of a live Entitlement, else null) and whether it is suspended. A bad view, sort or direction is 400.

Components in `apps/admin/src/components`:
- `DataTable.tsx`: the toolbar search (after a pause, `/` focuses it, Esc clears, matches highlighted), a sortable header (ascending, descending, unsorted, `aria-sort`), Columns (any but the identity column can be hidden; hiding the sorted one clears the sort), compact rows, the footer "1–25 of 140 · filtered from 312" with Previous and Next, ↑ ↓ between rows and ↵ or Space to open, a row menu, and the states: loading dims the rows, empty says what makes a row appear, no-match names the term with Clear search, and an error is a line in the body with Retry. A page whose rows are gone says "0 of N" and leaves Previous on.
- `Menu.tsx`: the actions on one thing; destructive last below a divider, in danger; one Staff may not use stays, disabled, with its reason; arrows move, Esc returns to the trigger.
- `Segmented.tsx`: views of one list with their counts.

Collectors: `CollectorsTable.tsx` on the data table, 25 a page: the person cell (initials, Staff in ink; handle over e-mail), plan and status as pills, joined in mono, jerseys right-aligned; the views All, On a plan and Suspended with counts; search, view, sort and page in the address. A row's menu holds Open, Staff actions in the audit log, and Revoke sessions (destructive, through the Sheet with a toast; disabled on Staff's own row with the reason). `CollectorsPage` shows it in place of its old users table, which is gone; the header search no longer serves Collectors.

Not as written:
- The person cell shows initials only: the list does not carry the avatar, and a tint "derived from the handle" has no locked colours. Both flagged for the lock.
- Filters with counts are ticket 44.
- On a hovered row the neutral pills share the hover grey; a lock gap to flag.

Tests: `apps/api/tests/admin-collectors-table.test.ts` (5), `apps/admin/src/pages/collectors-table.test.tsx` (15); the Collectors cases of `list-view` and `collectors-paging` now describe the new table (25 a page, the toolbar search, the new footer). 25 mutations, all caught.

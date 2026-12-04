# 43 · Every list is the same data table, starting with Collectors

Status: draft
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

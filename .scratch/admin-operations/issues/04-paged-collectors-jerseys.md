# 04 · Collectors and jerseys page in the database

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-collection*.ts, packages/api-contract/src/admin/collectors.ts, apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/components/**
Stories: 6, 10

## What to build
The Collectors table, the all-jerseys table and one Collector's jerseys take `limit` and `offset` and return `rows` and `total`. Search runs in SQL. One jersey with no side label is a row with an empty label.

## Acceptance criteria
- [ ] Each list returns at most `limit` rows (default 50, max 100) and the true `total` for the search.
- [ ] A bad `limit` or `offset` is a 400.
- [ ] No query passes one bind parameter per row of a whole table.
- [ ] A jersey whose club or team has no label does not fail the list.
- [ ] Admin shows the range and Previous / Next, as the design lock's pagination footer.
- [ ] `%` and `_` in a search match literally.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. No pixel seam.

# 04 · Collectors and jerseys page in the database

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/admin/admin-collection*.ts, apps/api/src/admin/like-pattern.ts, packages/api-contract/src/admin/collectors.ts, apps/admin/src/pages/Collector*.tsx, apps/admin/src/components/**
Stories: 6, 10

## What to build
The Collectors table, the all-jerseys table and one Collector's jerseys take `limit` and `offset` and return `rows` and `total`. Search runs in SQL. One jersey with no side label is a row with an empty label.

## Acceptance criteria
- [x] Each list returns at most `limit` rows (default 50, max 100) and the true `total` for the search.
- [x] A bad `limit` or `offset` is a 400.
- [x] No query passes one bind parameter per row of a whole table.
- [x] A jersey whose club or team has no label does not fail the list.
- [x] Admin shows the range and Previous / Next, as the design lock's pagination footer.
- [x] `%` and `_` in a search match literally.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect. No pixel seam.

## State 2026-12-01

Built. The write-scope grew by the two Collector drill pages and `like-pattern.ts`: without a pager on the Collector page its jerseys past 50 would be unreachable, and the drill of a jersey without a label answered 404 too, so Staff could not take it down. Pages are ordered by creation time and then id, so rows that share a timestamp do not repeat or vanish. The pager shows on the Collector page only when there is more than one page. Tests in `admin-paged-collectors.test.ts` and `collectors-paging.test.tsx`.

A Take-down of a jersey without a label still sends its owner no mail, because the mail names the club.

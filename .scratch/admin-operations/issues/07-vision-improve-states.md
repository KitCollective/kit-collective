# 07 · Vision improve has a state machine, and its tables page

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/admin/admin-vision*.ts, packages/api-contract/src/admin/vision-*.ts, apps/admin/src/pages/CollectorsPage.tsx, apps/admin/src/components/TablePagination.tsx
Stories: 7, 21

## What to build
Apply and Dismiss work only on a `proposed` row. The alias and the status change are one transaction. Admin can page Vision labels and proposals to the end.

## Acceptance criteria
- [x] Apply or Dismiss on an `applied`, `noted` or `dismissed` row is a 409 and changes nothing.
- [x] Two concurrent Applies create one alias; the loser gets 409, never 500.
- [x] A failed status update leaves no alias behind.
- [x] Admin pages labels and proposals, and shows the buttons only on a proposed row.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

## State 2026-12-01

Built. Apply and Dismiss are one conditional update from `proposed`, so the row lock decides who wins; Apply writes the alias in the same transaction. A refused decision answers 409 with "This Vision improve is already <status>." An alias that another writer adds at the same moment is not an error.

Both lists already took `limit` and `offset`; their order now has a tie-break, so no row is skipped or shown twice when times are equal. Admin pages both with the shared footer, reads the page again after every decision (also a refused one), and goes back a page when the last row on it is decided. The hit rate stays in the Vision labels toolbar. `packages/api-contract` is unchanged. Tests in `admin-vision-improve-states.test.ts` and `vision-tables.test.tsx`.

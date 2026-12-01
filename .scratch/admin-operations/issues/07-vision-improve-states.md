# 07 · Vision improve has a state machine, and its tables page

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-vision*.ts, packages/api-contract/src/admin/vision-*.ts, apps/admin/src/pages/CollectorsPage.tsx
Stories: 7, 21

## What to build
Apply and Dismiss work only on a `proposed` row. The alias and the status change are one transaction. Admin can page Vision labels and proposals to the end.

## Acceptance criteria
- [ ] Apply or Dismiss on an `applied`, `noted` or `dismissed` row is a 409 and changes nothing.
- [ ] Two concurrent Applies create one alias; the loser gets 409, never 500.
- [ ] A failed status update leaves no alias behind.
- [ ] Admin pages labels and proposals, and shows the buttons only on a proposed row.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

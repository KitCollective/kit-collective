# 06 · Master data lists page in the database and accept only real filters

Status: draft
Blocked by: none
write-scope: apps/api/src/admin/admin-catalog*.ts, packages/api-contract/src/admin/catalog.ts, apps/admin/src/pages/MasterDataPage.tsx
Stories: 8, 9

## What to build
Club and league lists page in SQL instead of loading every row. The player total counts what the list can show. The list contract drops `kitType` and `hasPhoto`, and refuses `seasonId` where it does nothing. Query keys the contract does not know are refused.

## Acceptance criteria
- [ ] Clubs and leagues issue one paged query plus one count; order and results match today's.
- [ ] Player `total` equals the rows reachable by paging.
- [ ] `kitType`, `hasPhoto` or any unknown key is a 400; `seasonId` outside clubs is a 400.
- [ ] Admin sends none of the refused keys.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

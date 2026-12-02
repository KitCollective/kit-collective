# 06 · Master data lists page in the database and accept only real filters

Status: merged on development 2026-12-02
Blocked by: none
write-scope: apps/api/src/admin/admin-catalog*.ts, packages/api-contract/src/admin/catalog.ts, apps/admin/src/pages/MasterDataPage.tsx
Stories: 8, 9

## What to build
Club and league lists page in SQL instead of loading every row. The player total counts what the list can show. The list contract drops `kitType` and `hasPhoto`, and refuses `seasonId` where it does nothing. Query keys the contract does not know are refused.

## Acceptance criteria
- [x] Clubs and leagues issue one paged query plus one count; order and results match today's.
- [x] Player `total` equals the rows reachable by paging.
- [x] `kitType`, `hasPhoto` or any unknown key is a 400; `seasonId` outside clubs is a 400.
- [x] Admin sends none of the refused keys.

## Seams
`packages/api-contract` `/v1` over HTTP (existing). The first commit is the failing test that shows the defect.

## State 2026-12-01

Built. Each list is one grouped query that keeps only rows with a label; the count and the page both read from it, so the total is what paging reaches. Search is part of the query instead of a first read of every match. The marks or photos of the page's own rows are still looked up after it. Equal labels are ordered by id.

`leagueIds` on the league list is refused too: it did nothing there (story 8). Admin could send it after a change of tab, so it now sends a table only the filters that table has, and shows Filters as on only when one applies. `countryId` and `leagueId`, undocumented aliases in the controller, are refused as unknown keys; nothing in the repository sends them.

Old and new API answered the same rows for 29 queries over 2,806 listed clubs, 193 leagues and 1,879 players (one player search differed only in the order of equal labels). With some 50,000 labels the old club list hit the API's statement timeout; the country label lookup could not use the index. It now can, and the deepest club page went from 2.1 s to 31 ms on the smaller set.

`%` and `_` in a Master Data search are still wildcards; that is unchanged. Tests in `admin-master-data-lists.test.ts` and `master-data-filters.test.tsx`.

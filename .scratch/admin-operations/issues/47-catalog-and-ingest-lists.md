# 47 · Clubs, competitions, players and the Ingest views on the shared table

Status: built
Blocked by: 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/ingest/**, packages/ingest/src/**, apps/admin/package.json, apps/admin/THIRD_PARTY_NOTICES.md, pnpm-lock.yaml
Stories: 89 to 93 for master data and Ingest

## What to build
Move Clubs and teams, Competitions (today's leagues), Players and their drill pages, and the four Ingest views (Jobs, Issues, Coverage, Mappings) and the job page onto the data table, the record layout and the Segmented control.

## Acceptance criteria
- [x] Clubs and teams: the team identity cell (mark, name over country), with Club and National team as a Segmented view; Competitions and Players likewise with their cells.
- [x] The drill pages use the record layout; the club-season page stays reachable from a club.
- [x] Ingest: Jobs, Issues, Coverage and Mappings switch with a Segmented control; Mappings' Unmapped, Mapped and Dropped and Issues' Open and Resolved become Segmented views with counts; status, stage and reason become filters.
- [x] The budget panel stays above the Ingest views as label-over-value details, not tiles.
- [x] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The master data and ingest admin endpoints over HTTP where search, sort or facets are added; Admin behaviour tests against a fake API.

## Notes
- Kits, Brands and sponsors as places are Milestone 10.
- Flags (lock: Admin 2.0 · 5, Flag, 2026-12-04): this ticket builds the Flag component once (`flag-icons`, 4:3, bundled) and uses it on the team identity cell, a national team without a mark, and the Collectors country filter (ticket 44).

## State 2026-12-04

Built in two parts. Part 1 (PR #671, merged): flags, the catalog lists on the shared table, the Ingest views on a Segmented control and the credit budget as label over value. Part 2: the four Ingest lists on the shared table with view and facet counts from the API, and the drill pages in the record layout. Part 1's notes follow first, then part 2's.

Flag: `apps/admin/src/components/Flag.tsx` (`Flag`, `CountryName`, `flagUrl`) from `flag-icons` 7.6 (MIT, listed in `apps/admin/THIRD_PARTY_NOTICES.md`). The 4:3 SVGs are bundled as files (`?no-inline`) and fetched per country when shown; no CDN. 16 × 12 beside text, 32 × 24 as a mark, `aria-hidden`, nothing when the country has no flag. The 2 px radius is the token `--radius-flag`.

Collectors: the country facet answers each country's `code` (ISO 3166 alpha-2), and the Country filter shows the flag in its list and its token. The data table's filter values take an optional `flag`.

API: `/v1/admin/catalog/stamdata` answers `totalAll`, `facets` (country with label and code, league for clubs and players) and each row's `countryCode`. `entityType=national_team` lists national teams (country filter and search; `leagueIds` and `seasonId` are 400), and Clubs and teams answers `views` (club, national_team) under the search and the country. A national team's mark is served at `/v1/admin/catalog/national-teams/:id/mark`.

Admin: `/clubs`, `/competitions` and `/players` are the shared data table, 25 a page: the identity cell (mark, name over the country with its flag), Born for players, Club and National team as a Segmented view with counts, Country and League as filters with counts (League not on national teams or competitions), all in the address (`view`, `country`, `league`, comma separated; anything that is not an id is dropped). An old `/stamdata?countryIds=…&leagueIds=…` address keeps its filters as `country` and `league`. A national team without a mark shows its flag as the mark. A country with no name yet is named by its ISO code, in the cell and in the Collectors filter, never as no country. The tabbed Master Data page and the Filters sheet are gone.

Gaps (flagged, not invented):
- A national team has no record page, so its rows do not open (the data table's `onOpen` is now optional; such rows get the default cursor). A national team record page is a follow-up.
- The lists have no sorting; the order is by name, as before. The lock gives the table sorting but this ticket does not ask for a sort key on the catalog.
- The facets leave out rows with no country (a player can have none); the Collectors filter has a "No country" value, the catalog filters do not.

Ratchet: `scripts/check-admin-stamdata-navigation.mjs` now reads `recordPath` (one `case` per list type, each to a `/stamdata/` page) and checks the hand-rolled `<table className="data-table">` pages only; a page on the `DataTable` component gets its header and states from it.

Tests: `apps/api/tests/admin-catalog-table.test.ts` (new, 11), `apps/api/tests/admin-master-data-lists.test.ts` (a fixed number of statements per list instead of two; the empty answer carries the totals), `apps/api/tests/admin-collectors-table.test.ts` (country code); `apps/admin/src/components/flag.test.tsx` (new, 7), `apps/admin/src/pages/catalog-table.test.tsx` (new, 10), `master-data-filters.test.tsx` and `master-data-page.test.ts` rewritten for the shared table, `list-view.test.tsx` on `/clubs`, `collectors-table.test.tsx` and `places.test.ts` (flags, old filter names).

Mutation runs: Admin 54 mutations over the Flag, the data table's flag, the catalog page and the address, all caught after added tests. API 36 over the catalog service and the Collectors facet: 21 caught first, the rest closed by tests for each list's filters keeping their own values, the national team search by own and country name, distinct counts and the English-over-Danish country name; one survivor was a dead null filter, removed.

Checked in the browser on a local demo database: Clubs and teams (both views, the flags, the filter), Competitions, a national team with its flag as the mark and a country with no name.

### Part 2

API: each Ingest list answers its counts from one grouped read over the same filters as the list. Jobs: `totalAll` and a `status` facet. Issues: `totalAll`, `views` (open, resolved) and facets for reason (`code`), severity and stage; `openByCode` is gone, replaced by the reason facet, which also follows the view and the other filters (Admin was its only reader). Coverage: one shared CTE for the list and its counts; `totalAll` and facets for coverage status, kind and country (with its code). Mappings: `views` (unmapped, mapped, dropped) under the kind filter, and a kind facet under the view. Each facet counts its values without its own filter; `totalAll` ignores every filter.

Admin: Jobs, Issues, Coverage and Mappings are the shared data table. Issues' Open and Resolved and Mappings' Unmapped, Mapped and Dropped are Segmented views with counts; status, reason, severity, stage, coverage, kind and country are filters with counts, in the address. The API takes one value per filter, so on these tables a new value replaces the chosen one (`list-address.ts`), and choosing it again clears it. The data table's search is optional; no Ingest list has a search in the API, so none shows a field. Two dot chains are gone: Coverage has its own Kind column and the country with its flag, and an issue's meta reads "Error: message, seen n times".

Record layout: `apps/admin/src/components/RecordPage.tsx`, the shared record page: a header with the back link, mark, name, state and actions; a main column of hairline sections; a right rail of label-over-value details (a missing value is a dash). On it: Club (facts in the rail; Players, Jerseys and Honours with the season in the main column), Competition, Player, Season, Club season (back goes to its club), an ingest job (status pill and the controls its status allows in the header; pages, mode, credits, requester and created in the rail; the reason it stopped and its pages in the main column) and a club's coverage (Start job in the header, kind and country with its flag in the rail). Tickets 45 and 46 can use the same component.

Gaps (flagged, not invented):
- The kit page is unchanged: Kits as a place are Milestone 10.
- A job's pages stay a plain table with a State select, not the shared table: the items API answers no counts per state.
- The competition and player rails name the country without its flag: their drill answers carry the label but no country code.

Tests: API `admin-ingest-mappings`, `admin-ingest-issues`, `admin-ingest-jobs` and `admin-ingest-coverage` (counts, facets without themselves, the total of all under a filter); Admin `ingest-*.test.tsx` for the four tables, `record-layout.test.tsx` (new, 6), `ingest-job-page.test.tsx` and `ingest-coverage.test.tsx` for their record pages, `club-drill-page.test.ts` now holds the record layout instead of the identity strip.

Mutation runs: Admin 22 over the four tables and the one-value rule, 18 caught first, the rest closed by tests for switching between two values, the "filtered from" count on Issues and Unmapped leaving the address; 10 over the record page, 9 caught first, the club season's back link then tested. API 17 over the counts, 14 caught first, the rest closed by filtering Coverage by a kind and a country no row has.

Checked in the browser on the local demo database: the Ingest views (budget, Jobs, Coverage with flags, Mappings with its view counts), a club's coverage record and FC København's record page; no console errors.

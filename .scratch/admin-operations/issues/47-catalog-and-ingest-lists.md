# 47 · Clubs, competitions, players and the Ingest views on the shared table

Status: in progress
Blocked by: 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/ingest/**, packages/ingest/src/**, apps/admin/package.json, apps/admin/THIRD_PARTY_NOTICES.md, pnpm-lock.yaml
Stories: 89 to 93 for master data and Ingest

## What to build
Move Clubs and teams, Competitions (today's leagues), Players and their drill pages, and the four Ingest views (Jobs, Issues, Coverage, Mappings) and the job page onto the data table, the record layout and the Segmented control.

## Acceptance criteria
- [ ] Clubs and teams: the team identity cell (mark, name over country), with Club and National team as a Segmented view; Competitions and Players likewise with their cells.
- [ ] The drill pages use the record layout; the club-season page stays reachable from a club.
- [ ] Ingest: Jobs, Issues, Coverage and Mappings switch with a Segmented control; Mappings' Unmapped, Mapped and Dropped and Issues' Open and Resolved become Segmented views with counts; status, stage and reason become filters.
- [ ] The budget panel stays above the Ingest views as label-over-value details, not tiles.
- [ ] Follows `docs/design-system.md`, Revision 2026-12-04 (Admin 2.0); anything it does not cover is flagged on this ticket, not invented.

## Seams
The master data and ingest admin endpoints over HTTP where search, sort or facets are added; Admin behaviour tests against a fake API.

## Notes
- Kits, Brands and sponsors as places are Milestone 10.
- Flags (lock: Admin 2.0 · 5, Flag, 2026-12-04): this ticket builds the Flag component once (`flag-icons`, 4:3, bundled) and uses it on the team identity cell, a national team without a mark, and the Collectors country filter (ticket 44).

## State 2026-12-04

Part 1 of 2 built (this PR): flags, and the catalog lists on the shared table. Of part 2, the Ingest views on a Segmented control and the credit budget as label over value are built; the Ingest lists on the shared table (view and facet counts from the API) and the drill pages in the record layout are not.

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

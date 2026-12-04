# 47 · Clubs, competitions, players and the Ingest views on the shared table

Status: draft
Blocked by: 43
write-scope: apps/admin/src/**, .scratch/admin-operations/**, packages/api-contract/src/admin/**, packages/api-contract/src/index.ts, apps/api/src/admin/**, apps/api/tests/**, apps/api/src/ingest/**, packages/ingest/src/**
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

# 05 · Club crests on collector surfaces

Status: built, not landed
Blocked by: none
write-scope: apps/api/src/collection/**, apps/api/src/catalog/**, packages/api-contract/src/**, packages/db/**

## What to build
Serve the club or national team mark with the collector's own jersey list, so a tile can show it. Showing marks to Collectors was decided by Nicklas on 2026-11-28; record that decision on the marks rather than ignoring their rights and visibility fields.

## Acceptance criteria
- [x] The own jersey list carries a mark URL, or none when there is no mark.
- [x] Only marks recorded as allowed for collectors are served; admin-only ones stay hidden.
- [x] No third-party image URL is stored or returned.
- [x] League logos are not part of this slice.
- [x] Covered at the HTTP contract with and without a mark.

## Built

- Own list: optional `markUrl`, served by `GET /v1/collection/marks/{club|national_team}/{id}` to a signed-in Collector.
- Recorded as `visibility: public` (migration 0042, new Seed inserts, ADR-0068). `rights` stays `unresolved`.
- Outside the write-scope: `seed/apify/src/catalog-marks.ts` (otherwise new marks would be stored hidden), `packages/domain`, `CONTEXT.md` and ADR-0002/0068.
- Not proven: against real mark bytes in a lane.


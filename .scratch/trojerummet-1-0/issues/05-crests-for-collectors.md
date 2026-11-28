# 05 · Club crests on collector surfaces

Status: ready
Blocked by: none
write-scope: apps/api/src/collection/**, apps/api/src/catalog/**, packages/api-contract/src/**, packages/db/**

## What to build
Serve the club or national team mark with the collector's own jersey list, so a tile can show it. Showing marks to Collectors was decided by Nicklas on 2026-11-28; record that decision on the marks rather than ignoring their rights and visibility fields.

## Acceptance criteria
- [ ] The own jersey list carries a mark URL, or none when there is no mark.
- [ ] Only marks recorded as allowed for collectors are served; admin-only ones stay hidden.
- [ ] No third-party image URL is stored or returned.
- [ ] League logos are not part of this slice.
- [ ] Covered at the HTTP contract with and without a mark.

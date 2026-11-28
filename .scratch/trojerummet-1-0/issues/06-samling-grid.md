# 06 · Samling's grid on the new system

Status: ready
Blocked by: 03, 05
write-scope: apps/mobile/app/(tabs)/collection/index.tsx, apps/mobile/app/(tabs)/_layout.tsx, apps/mobile/src/collection/**, apps/mobile/src/components/collection-header.tsx, apps/mobile/src/components/jersey-tile*, apps/mobile/.maestro/**

## What to build
Move the Samling header, grid, loading, empty and error states to the new primitives, and tint the native tab bar from the theme. The facts block and shortcut chips stay as they are until milestone 2.

## Acceptance criteria
- [ ] The header shows "Samling" with the number of jerseys raised beside it and the capture action.
- [ ] The grid is two columns of `JerseyTile` with crest, club, season and player.
- [ ] A private jersey shows the lock; a jersey with unanswered bids shows the pill instead.
- [ ] Loading shows skeletons in the shape of tiles; empty shows the rail and one way to start; an error can be retried.
- [ ] The screen has no style sheet of its own.
- [ ] The tab bar stays `NativeTabs`; only its tint changes. No floating pill.
- [ ] Light and dark both read well, checked on a device or simulator.
- [ ] A device flow takes screenshots of filled and empty Samling.

# 06 · Samling's grid on the new system

Status: built, not landed
Blocked by: 03, 05
write-scope: apps/mobile/app/(tabs)/collection/index.tsx, apps/mobile/app/(tabs)/_layout.tsx, apps/mobile/src/collection/**, apps/mobile/src/components/collection-header.tsx, apps/mobile/src/components/jersey-tile*, apps/mobile/.maestro/**

## What to build
Move the Samling header, grid, loading, empty and error states to the new primitives, and tint the native tab bar from the theme. The facts block and shortcut chips stay as they are until milestone 2.

## Acceptance criteria
- [x] The header shows "Samling" with the number of jerseys raised beside it and the capture action.
- [x] The grid is two columns of `JerseyTile` with crest, club, season and player.
- [x] A private jersey shows the lock; a jersey with unanswered bids shows the pill instead.
- [x] Loading shows skeletons in the shape of tiles; empty shows the rail and one way to start; an error can be retried.
- [x] The screen has no style sheet of its own.
- [x] The tab bar stays `NativeTabs`; only its tint changes. No floating pill.
- [x] Light and dark both read well, checked on a device or simulator.
- [x] A device flow takes screenshots of filled and empty Samling.

## State 2026-11-29

Built, in PR #523, not landed. All nine regression flows passed on the iOS 27 simulator against a local API (the four add-jersey flows need the simulator in English for the picker's `Done`).

- **Followed the boards over this ticket**: the empty rail has two ways to start (camera, photos) and no add button in the header; seasons print short (`23/24`).
- **Outside the write-scope**: `Crest` and `JerseyTile` send the access token with the mark; `EmptyState` rail had no width (fixed); the old empty diagram is deleted; `check-mobile-tab-bar.mjs` reads the new header prop.
- **Seen with a test-only middleman in front of the local API**: loading skeletons, the error state and its retry, a crest mark fetched with the access token, player lines and a long club name (cut with an ellipsis). The mark image was a drawn stand-in, not a real mark.
- **Not tried**: haptics, motion, Android, a physical device.
- **Open**: sorted by club, the club name shows in the heading and again on each tile. Needs a design decision.
- The old `components/jersey-tile.tsx` keeps its Samling-only `caption` and `badge` props, now unused; remove with the old tile.

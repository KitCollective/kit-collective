# Samling 2.1: calmer top, side chips, filters, side page

Feature spec for the Samling place in `apps/mobile`. Design lock: `docs/design-system.md`, Trøjerummet 5 → **Revision 2026-12-03 · Samling 2.1** (A Samling, B Filtre, C Klubside). It supersedes the "Collection" line in Changes 2026-11-28. Domain nouns: `CONTEXT.md`.

Visual evidence (Paper file KitCollective App, page "20 Trøjerummet 2.0"):
- "Forslag · Samling 2.1 · roligere top, filtre og klubsæsoner (udkast)": A, B and C.
- "Efter ophængning · tre destinationer", phone 1.
- "Opstramning · Samling": the same top with the new tab bar and the profile chip.

Already merged and assumed here: the tab bar with Skjoldet in the center, tap and swipe motion with the swipe lock (`SwipeLockedScrollView`), the sub-page top row (`DrillHeader` with crest), the star `ConditionScale` and `SizeSegment`.

## Problem

Samling today:
- has a title with a raised count, a Gitter/Stativ switch in the header and a crest filter bar with "+n";
- has a "Vis og sortér" sheet with views (Alle, Åbne for bud, Med bud, Private) but no search, no decade or type filter, and no page per side;
- does not mark what just arrived after a hang-up, nor what is missing.

## Solution

As locked:
1. **Top**: "Samling" and "+" only; one summary line "N trøjer · N hold · ældste fra YYYY"; one tool row with a search field over the Collector's own jerseys, a sort pill (Nyeste, Ældste sæson, Hold A–Å), a filter button, a view button (Gitter ⇄ Stativ), and a removable chip per active filter.
2. **Side chips** replace the crest filter bar: "Alle N", then one chip per Side with crest, name and count, most jerseys first, scrolling sideways under the swipe lock. A tap opens the side page.
3. **Tiles** show at most one status pill: "Ny" > "N bud" > "Mangler sæson" / "Mangler hold".
4. **After a hang-up**: the new jerseys come first marked "Ny"; one line "N mangler · gør dem færdige ›" leads to the check flow while the session has unfinished jerseys.
5. **Filter sheet** "Filtrér" with Årti, Type and Vis kun chips, "Nulstil", and "Vis N trøjer" with a live count.
6. **Side page** under Samling: back, crest and side name on one row; the owned jerseys of that side. N/M, the span line, the progress bar and missing seasons with "+ Ønsk" appear only for a side whose season master data exists (Track B).

## User stories

1. As a collector, I want the top of Samling to be quiet, so that my jerseys come first.
2. As a collector, I want one line that sums up my collection in words, so that I see its size without charts.
3. As a collector, I want to search my own jerseys from Samling, so that I find one without leaving my collection.
4. As a collector, I want to sort by newest, oldest season or team.
5. As a collector, I want to filter by decade, type, open for bids, player print and signed, and see how many match before I apply it.
6. As a collector, I want a chip per club or national team with its count, so that I can jump to one side.
7. As a collector, I want a page per side that shows what I own, and later which seasons I miss with a quick "Ønsk".
8. As a collector, I want the jerseys I just hung up to come first and be marked "Ny".
9. As a collector, I want to see when jerseys from my last add still need work, and get to them in one tap.
10. As a screen-reader user, I want each chip, pill and filter announced with its count and state.

## Slices

Each slice is one PR against `development`. UI slices are checked in the simulator at large and AX3 text, and the text size is reset after (verify skill).

| # | Slice | Depends on | Write scope (globs) |
| --- | --- | --- | --- |
| 1 | **View model** (pure): summary line; side chips (count, order, mark); search over own jerseys (side, season, player, number); sorts Nyeste / Ældste sæson / Hold A–Å; filter model (Årti, Type, Vis kun) with a live count; tile pill priority. Replaces `COLLECTION_VIEWS` and the crest filter in `buildCollectionView` | none | `apps/mobile/src/collection/collection-view-model*`, `apps/mobile/src/collection/collection-filter*` (new), `apps/mobile/src/collection/collection-view-prefs*`, `apps/mobile/src/locales/{da,en}/collection.ts`, their tests |
| 2 | **Top, tool row and side chips**: `CollectionHeader` loses the raised count and the Gitter/Stativ segment; summary line; tool row (search field, sort pill, filter and view `IconButton`s, active filter chips); side chips under `SwipeLockedScrollView`, replacing `CrestFilterBar`; a side chip navigates to the side page route (stub until slice 4). Remove the old `ViewSortSheet` and `ActiveViewChip` | 1 | `apps/mobile/app/(tabs)/collection/index.tsx`, `apps/mobile/src/components/collection-header.tsx`, `apps/mobile/src/collection/{collection-header-style,crest-filter-bar*,active-view-chip*,view-sort-sheet}*`, `apps/mobile/src/collection/side-chip*` (new), `apps/mobile/src/collection/collection-tool-row*` (new), their tests |
| 3 | **Filter sheet**: `Sheet` "Filtrér" with three chip groups, "Nulstil", primary "Vis N trøjer"; wired to the tool row's filter button and active filter chips | 2 | `apps/mobile/src/collection/filter-sheet*` (new), `apps/mobile/app/(tabs)/collection/index.tsx` (wiring only), their tests |
| 4 | **Side page**: route `app/(tabs)/collection/side/[sideKey].tsx` with `DrillHeader` (back, `Crest` 40, name), the owned jerseys of that side; the N/M block and missing-season tiles with "+ Ønsk" (creates a Wish for side + season) rendered only when the side's season list is available, else hidden | 1 | `apps/mobile/app/(tabs)/collection/side/**`, `apps/mobile/src/collection/side-page*` (new), `apps/mobile/src/collection/side-seasons*` (new), their tests |
| 5 | **"Ny" and "N mangler"**: the hang-up records the saved jersey ids per Collector (kept until the next visit to Samling); those tiles sort first and carry "Ny"; one line under the side chips "N mangler · gør dem færdige ›" while the parked session has unfinished jerseys, opening the check flow. Tile pills render from slice 1's priority | 1, 2 | `apps/mobile/src/ui/jersey-tile*`, `apps/mobile/src/collection/new-since-hang-up*` (new), `apps/mobile/src/capture/hangBatch.ts` or `use-hang-up.ts` (record ids only), `apps/mobile/src/collection/draft-resume-row*`, their tests |

Slices 2 and 4 can run in parallel after 1. Slice 3 waits for 2. Slice 5 waits for 2.

Slice 5 touches the hang-up code that Ét flow's slice 5 (finale) also changes. Whichever lands second rebases; slice 5 here only adds the record call.

## Proof per slice

- **Logic** (slice 1, the "Ny" store in 5, side seasons in 4): vitest tests that call the module, red before and green after.
- **Screens**: `pnpm check:mobile-design-tokens`, the fixed-height ratchet (min heights only), and a simulator screenshot per changed screen at large and AX3, reset to large after. Say "not verified visually" where no screenshot was taken.
- **Navigation** (slice 2, 4): the side chips scroll sideways without changing tab; a tap opens the side page; back returns to Samling with the chips' scroll kept.

## Out of scope

- Season master data per side (Track B). Without it the side page shows owned jerseys only.
- Three-column density for large collections (not drawn).
- Search across other Collectors (Søg stays that place).

## Open decisions

- **Views that go**: the lock's Vis kun has Åben for bud, Med spillertryk, Signeret, Mangler data. Today's views "Med bud" and "Private" are not in it. Proposal: "Med bud" is covered by the "N bud" pill and Indbakke; "Private" goes as a filter. Nicklas decides.
- **"Mangler sæson / hold" and "Mangler data"**: the collection contract requires a side and a season on every saved jersey, so these never show today. Proposal: build them from the data (they light up if the save rule ever allows a missing season) and keep them out of the filter count until then.
- **"Nyeste" without a timestamp**: the contract has no `createdAt`. Proposal: keep the API's list order as "Nyeste", as today's "latest" does; add `createdAt` only if the order proves wrong.
- How "Ny" behaves across several hang-ups in a row: the lock proposes the latest hang-up only.

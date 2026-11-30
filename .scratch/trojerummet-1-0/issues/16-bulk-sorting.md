# 16 · Bulk: pick photos and watch them sort

Status: ready
Milestone: 3 · Start og tilføj mange
Blocked by: 15
write-scope: apps/mobile/app/(capture)/**, apps/mobile/src/capture/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- Bulk 1 · Vælg fotos
- Bulk 2 · Bunkerne dannes

## What to build
All of today's photos preselected, piles forming, and a condition question while waiting. Decide in the slice whether the system picker or an own picker is used; an own picker needs full photo access.

## Acceptance criteria
- [ ] Today's photos are preselected.
- [x] A condition answered while sorting shows preselected afterwards.
- [x] Piles move as photos are recognised; reduce motion fades.

## State 2026-11-30

**Picker (decided by Nicklas, 2026-11-30)**: an own picker on iOS, the system picker on Android. A no, or "only some photos", also gets the system picker.

**Built (Bulk 1), not yet seen on a device**: "Vælg fotos" with I dag, Seneste and Albums, everything from today preselected, "Kamera", and a count on the action. It replaces the system Photos picker only behind "Fotos" on the upload path. `expo-media-library` is excluded from Android, so no new Android permission. Chosen photos are copied to JPEG files; one that cannot be fetched is deselected and named, never dropped silently. The first acceptance criterion has behavior tests and is left unchecked until the screen has run in a native build.

**Open**: the native build. It needs `expo-media-library` compiled in, and `build-local.sh` stops below 12 GB free (9.6 GB were free).

**iOS permission text, to approve**: "KitCollective viser dine fotos, så du kan vælge flere billeder af dine trøjer på én gang." It replaces "KitCollective bruger dit galleri til at tilføje trøjer.", which message photos also showed. `PHPhotoLibraryPreventAutomaticLimitedAccessAlert` is set.

**Built (Bulk 2)**: the sorting place inside the bulk overview. Title, count and progress bar, a pile per jersey, the pile still being read, and "Hvilken stand er de fleste i?". The answer is preselected on every jersey from these photos, including piles that form later, and is stored with the session. A condition the Collector chose on one jersey stays.

**Choices not drawn or written down, to confirm**:
- The own picker also opens for a single jersey, so today's photos are preselected there too.
- The action reads "Sortér n fotos" from four photos, "Brug n foto(s)" for one to three and "Vælg fotos" with none.
- Albums is a list of names; "Alle albums" leads back. "Ingen fotos fra i dag" and the line for photos that cannot be fetched are new copy.
- The place stays up after sorting until the question is answered or skipped. Lifting a finger after sorting has ended moves on; "Færdig" does the same for a screen reader.
- "Sortér selv i stedet" is kept while sorting. "Start med *trøje*" is gone, as the board has no primary button.
- The board's line "Du kan lukke appen. Vi giver besked, når bunkerne er klar." is left out: no push exists (ticket 19) and grouping is applied by the open app.

**Gaps**:
- During sorting a pile reads "Trøje n · n fotos" with an empty crest place. Club, player and season come from the identity read, which only runs on Confirm. Running it while sorting would cost a second read per jersey unless Confirm skips jerseys already read. Not decided.
- The draft carries no crest mark, so a crest is an initial (as in ticket 15).
- The slice flows `KIT-282` to `KIT-284` wait for `overview-progress` to disappear; they now also need "Spring over" or an answer. Not changed.

**Outside the write-scope**: `src/drafts/db.ts` (column `sorting_condition`), `src/kit-theme/theme.ts` (`motion.crestAfter`), the unused skeleton row removed from `src/components/capture-overview-row.tsx`, and older overview tests follow the new place.

**Seen on the iOS 27 simulator** (local API, fixed Vision `mixed-grouping`, eight photos; the cached native binary with this branch's JavaScript swapped in; flows written for this check and not committed): the sorting place from "Sorterer 8 fotos" to three piles, the photo travelling up into its pile, reduce motion with no travel, the answer 7 preselected on Confirm.

**Not seen**: the crest fading in (no pile had a club), a screen reader, dragging on the scale, "Færdig", "Spring over", a slow or failing Vision, dark mode, large Dynamic Type, small phones, Android, a physical device. No flow in `.maestro/regression` was run.

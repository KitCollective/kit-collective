# 12 · Dark check of Samling and jersey

Status: ready
Milestone: 2 · Samling og trøje
Blocked by: 08, 09, 10, 11
write-scope: apps/mobile/src/ui/**, apps/mobile/src/kit-theme/**

## Boards (Paper page 20)
- 16 Mørk · Samling
- 17 Mørk · Egen trøje

## What to build
Walk milestone 2 in dark, large text and reduce motion on a simulator.

## Acceptance criteria
- [ ] Both dark boards match.
- [ ] Large text does not clip.
- [ ] A device flow screenshots grid, rail and jersey.

## State 2026-11-30

Not done. The large-text fixes are built and tested, but **they have not been seen on a simulator**, so no criterion is ticked.

Seen (iPhone 17, iOS 27, before the fixes, fixture collection, Reduce Motion on):
- Dark, ordinary text: grid, rail, one jersey forward, own jersey page. Colours match the tokens.
- Dark, large text (`accessibility-large`): the Samling header broke "SAMLING" into a letter or two per line. The run stopped there, so rail and jersey page were never seen in large text.

Fixed: the Samling header stacks with large text and fits its title to one line; a tile stacks club and season; the season stays beside a club name on the own jersey page; the pinned jersey title may take two lines.

Device flow: `apps/mobile/.maestro/slices/trojerummet-12.yaml` (dark and text size are set with `simctl`; the flow switches the collector's appearance to System).

Not seen: the fixes, light with large text, the text tabs on the rail in large text, sheets in large text, motion with Reduce Motion (screenshots only), VoiceOver, real crests and league marks, Android, a real device.

Differences from boards 16 and 17, not changed:
- Every crest gets a light square plate in dark; board 16 plates only the Juventus mark. The API says nothing about which mark needs it.
- The league shows its first letter, not its logo (no league mark in the owner's list).
- The grid and rail switch has rounded corners (`radius.md`); the board draws a pill.

Outside the write-scope: `src/collection/collection-header-style.ts`, `src/components/collection-header.tsx`, `src/jersey-detail/jersey-header*`.

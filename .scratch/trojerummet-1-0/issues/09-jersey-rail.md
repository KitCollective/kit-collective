# 09 · The rail (Stativ)

Status: built, not landed
Milestone: 2 · Samling og trøje
Blocked by: 07
write-scope: apps/mobile/app/(tabs)/collection/**, apps/mobile/src/collection/**, apps/mobile/src/ui/**, apps/api/src/collection/**, packages/api-contract/src/collection/**

## Boards (Paper page 20)
- 02 Stativet (det unikke)

## What to build
Grid/rail switch and `JerseyRail` grouped by team, decade or league. Decade comes from the season, league from the team season; no new stored data.

## Acceptance criteria
- [x] The choice of grid or rail is remembered.
- [x] Grouping by team, decade and league works; a missing league has its own group.
- [x] Tapping a jersey brings it forward before it opens; reduce motion fades only.
- [x] Grouping is tested as a pure function.

## State 2026-11-30

Built, not landed. Grouping, slice geometry and the stored choice are unit tested; **the rail was never seen on a simulator or device**, and its motion, haptic, header width and reduce motion are untried. No device flow covers the rail yet.

- **No API or contract change**: `leagueId` and `leagueLabel` already come from the jersey's season. National teams have no league and hang under "Uden liga".
- **Kept against the rail board** (the text wins): the header keeps the raised count and the capture action. The crest filter and Vis og sortér belong to the grid; the rail shows the whole collection.
- **Not drawn, chosen**: grouping starts on Hold and is not remembered; no jersey is forward until one is pressed; groups run A–Å (decades oldest first), jerseys oldest season first; no bid pill or lock on a slice (both are spoken); the loading state shows the switch, empty and error do not.
- **Token gaps**: no 34 pt print role for the group headings (`season`, 44, used) and none for the 58 and 150 pt slices (built from `size.row` and `space.xxxl`: 56, 144; forward 168 × 210).
- **Motion**: neighbours give way by transform and the forward jersey fades and grows in; the row's height changes at once.
- **Shared component gap**: `ScreenHeader` takes one action, so the switch and capture sit beside it.
- **Header width**: title, count, switch and add are tight at 390 pt; check on a narrow phone and with large text.
- **Outside the write-scope**: `components/collection-header.tsx`, tests in `apps/mobile/tests/`.


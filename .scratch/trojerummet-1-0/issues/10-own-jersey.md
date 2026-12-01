# 10 · Own jersey page

Status: built, not seen
Milestone: 2 · Samling og trøje
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/collection/[jerseyId].tsx, apps/mobile/src/jersey-detail/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 03 Egen trøje (renamed "Forældet · 03 Egen trøje" on 2026-12-01; ticket 38 builds its replacement)
- Egen trøje · Mere
- Egen trøje · Slet · bekræft
- Egen trøje · Åben for bud · slået til
- Egen trøje · Mangler oplysninger

## What to build
`JerseyHeader`, bid row, `FactsRow`, `PhotoStrip` and switches. No player block, no label box. Condition shows today's value until 13 lands.

## Acceptance criteria
- [x] Facts show without boxes; missing facts are offered as an action.
- [x] Open for bid can be switched on the page.
- [x] Delete asks first.
- [x] Loading error can be retried (not drawn: follow the system error board).

## State 2026-11-29

Ticked on tests only (recipes, view model, source wiring). **No screen has been seen**: no simulator, no native build, and no device flow has run.

Not seen: the page (full, missing facts, private, with and without bids), the pinned header, More, delete confirm, the bidding toast, loading, load error, not found, dark, large text, VoiceOver, Android.

### Gaps and choices to confirm

- The fact, season, player and club sheets keep the old look. Only condition is drawn (ticket 13).
- Editing is not drawn: crest and name change the club, the season its season, the type and the player on the line under the name each themselves.
- Facts always include Badge (set or "Tilføj"), so a jersey with a league has four columns; "03 Egen trøje" draws three.
- The owner's list has no league mark, so the league shows its first letter in a circle.
- The bid row reads "n bud venter på svar", not "To samlere har budt": the API gives no bidder count.
- More says "Tilføj foto", not "Tilføj eller skift fotos": a photo cannot be swapped or removed.
- The top photo still swipes through all photos (kept behaviour); the photos below the facts do not open.
- Gone with the new composition: "Trøje nr. n", the thumb strip, the count pill, the player block.
- Provisional copy (not drawn): "Tilføjer foto …", the load error title and body, "Slået fra, fordi trøjen er privat".
- The photo is 4:5 (`JerseyPhoto`), taller than the 430 drawn; the delete thumb is 48 wide, not 72.

### Shared components (not changed here)

- `ListRow` inside `Sheet` is inset twice (sheet body and row margin).
- `DrillHeader` cannot give its back button a `testID`, and its title is left-aligned (drawn centred).
- `Pressable` takes no `accessibilityHint`, so the header, facts and bid row use the native one with `pressStyle`.
- `src/jersey-detail/jersey-detail-rows.tsx` and `jersey-photos.tsx` now serve only the foreign jersey (ticket 22).
- `scripts/mobile-style-baseline.json` lost one entry, outside the write-scope, because CI requires it.

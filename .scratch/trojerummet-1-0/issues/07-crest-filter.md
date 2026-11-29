# 07 · Crest filter and count on Samling

Status: ready
Milestone: 2 · Samling og trøje
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/collection/**, apps/mobile/src/collection/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- Samling · Filtreret · Arsenal
- Samling · Filtreret · intet resultat

## What to build
Replace the shortcut chips and facts block with `CrestFilterBar`. Collection shortcuts are removed from the app (decided by Nicklas, 2026-11-29); the `Samling · Genveje · rediger` drawing is not built. Saved shortcut data and its API stay untouched.

## Acceptance criteria
- [ ] "Alle" plus one crest per club and national team in the collection; one tap filters.
- [ ] A filter with no result says so and offers to clear it.
- [ ] The raised count follows the filter.
- [ ] No way to create, edit or apply a shortcut remains in the app.

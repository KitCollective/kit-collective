# 20 · Search home and typeahead

Status: in-progress
Milestone: 4 · Søg, bud og indbakke
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/search/**, apps/mobile/src/search/**, apps/mobile/src/ui/**, apps/api/src/catalog/**, packages/api-contract/src/**

## Boards (Paper page 20)
- 05 Søg
- Søg · Typeahead · Mens du skriver
- Søg · Typeahead · Ingen resultater

## What to build
League logos without boxes, my teams with names, underline tabs. League marks are not served to Collectors yet (05 covered clubs and national teams only).

## Acceptance criteria
- [ ] League marks are served the same way as club marks.
- [x] Loading and offline have a state (not drawn).
- [x] "Se alle" has a destination (not drawn).

## Built

- Home: title, Søg field, "Dine hold" (the sides of the Collector's own jerseys; the most collected sides when there are none), "Åbne for bud" (first four, "Se alle" opens the whole list) and "Samlere".
- Typeahead and "Ingen resultater" on the new theme and shared components.
- Loading is a skeleton; offline and a failed load are a Banner with "Prøv igen" that keeps what is already shown.
- The field is a domain component (`src/search/search-field.tsx`); there is no shared one.

## Kept from the current lock, not drawn

- "Samlere" shelf, "Se alle", and the jersey count after the kind in a typeahead hit ("Spiller · 2 trøjer"; the board shows the kind only).

## Open

- League marks and the "Ligaer" row: not built. Serving them needs `packages/domain`, a `packages/db` migration and an ADR, all outside this write-scope.
- A league logo has no destination: no league page is drawn or listed.
- Tiles show the kit type, not the player: the discover response carries no player.
- Shared `Avatar` has no 44 size; a Collector row shows 32 in the 44 slot.

## Not seen

- No screen was opened in a simulator or on a device: layout, dark mode, keyboard, Dynamic Type, VoiceOver and Android are unseen.
- No device flow was run.
- Crest bytes against a real lane.

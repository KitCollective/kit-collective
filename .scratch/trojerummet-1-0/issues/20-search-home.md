# 20 · Search home and typeahead

Status: landed on development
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
- [x] League marks are served the same way as club marks.
- [x] Loading and offline have a state (not drawn).
- [x] "Se alle" has a destination (not drawn).

## Built

- Home: title, Søg field, "Dine hold" (the sides of the Collector's own jerseys; the most collected sides when there are none), "Åbne for bud" (first four, "Se alle" opens the whole list) and "Samlere".
- Typeahead and "Ingen resultater" on the new theme and shared components.
- Loading is a skeleton; offline and a failed load are a Banner with "Prøv igen" that keeps what is already shown.
- The field is a domain component (`src/search/search-field.tsx`); there is no shared one.

## Kept from the current lock, not drawn

- "Samlere" shelf, "Se alle", and the jersey count after the kind in a typeahead hit ("Spiller · 2 trøjer"; the board shows the kind only).

## League marks (scope widened)

Nicklas approved on 2026-11-30 that league marks are shown to Collectors, outside this write-scope: `packages/domain`, migration `0044_catalog_mark_league_visibility`, ADR-0069 with a supersession note on ADR-0068, `CONTEXT.md`, and the tests of the old rule (`catalog-mark-visibility`, `collection-marks`). League marks only, signed-in app surfaces; `rights` stays `unresolved`.

Not proven: the API test and the migration have not run (no database here; CI is their first run), and no real league mark bytes.

## Open

- The "Ligaer" row is not built: the app has no list of leagues to draw it from.
- Seed's mapper (`seed/apify/src/map/index.ts`) still stores new club and league marks as `admin_only`; only the catalog-marks run uses the Collector rule. Not changed.
- Migration `0044` must be applied after the waitlist migration `0043` (open PR 511), or Drizzle skips one of them.
- A league logo has no destination: no league page is drawn or listed.
- Tiles show the kit type, not the player: the discover response carries no player.
- Shared `Avatar` has no 44 size; a Collector row shows 32 in the 44 slot.

## Not seen

- No screen was opened in a simulator or on a device: layout, dark mode, keyboard, Dynamic Type, VoiceOver and Android are unseen.
- No device flow was run.
- Crest bytes against a real lane.

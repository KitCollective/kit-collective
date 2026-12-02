# 30 · Profile front and edit

Status: landed on development
Milestone: 6 · Profil og privatliv
Blocked by: 06
write-scope: apps/mobile/app/(tabs)/profile/**, apps/mobile/src/profile/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 11 Profil (renamed "Forældet · 11 Profil" on 2026-12-01; ticket 37 builds its replacement)
- Profil · Rediger profil · Udfyldt
- Profil · Rediger profil · Gem fejlede
- Profil · Brugernavn-ark · Ledigt
- Profil · Brugernavn-ark · Optaget
- Profil · Om mig-ark · Skriver
- Profil · Fødselsdato-ark · Datohjul
- Profil · Køn-ark · Valgt
- Profil · By · Vælg by
- Profil · By · Vælg land
- Profil · Favoritter · Udfyldt
- Profil · Favoritter · Tom
- Profil · Se som andre · Egen visning

## What to build
Restyle the profile front, edit screen, its sheets and favourites.

## Acceptance criteria
- [x] A failed save keeps the input.
- [x] A taken username says so.

## State 2026-11-29

Both criteria are proven by `apps/mobile/tests/profile-field-edit.test.ts`. All mobile tests, typecheck and the repo checks pass.

- **Not seen**: no screen or sheet was opened on a simulator or device (light, dark, keyboard, wheel, Dynamic Type, VoiceOver). No device flow was run.
- **Not built**: `Profil · Køn-ark`. Gender exists in neither the API nor the database, and a migration is outside this write-scope.
- `Profil · Fødselsdato-ark` is built (`src/profile/birthday-sheet.tsx`); ticket 31 opens it from the settings list.
- Se som andre is its own screen in the Profil stack, built from the Collector's own non-private jerseys. The peer screen under Søg is untouched.

Gaps, reported and not invented around:

- `Sheet` does not move for the keyboard and caps a form at 80% height. `src/profile/keyboard-spacer.tsx` lifts the content on iOS; Om mig may clip on a small phone.
- `Sheet` has no title action, so Ryd sits under the field, not beside the title.
- `Avatar` stops at 64 (the lock draws 88 on Rediger profil). There is no search field in `src/ui`, so city search has no magnifier.
- `EmptyState` draws hangers; the empty favourites board draws jersey photos.
- The favourites response has no crest or player: tiles show the crest's text fallback and the kit type.
- `ScreenHeader` fills its action dark; the board draws it light.
- The board does not say which three jerseys the front strip shows: the first photo of the first three.
- Plus is a status row until ticket 31 gives it a page.

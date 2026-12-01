# 22 · Another Collector's jersey

Status: landed on development
Milestone: 4 · Søg, bud og indbakke
Blocked by: 20
write-scope: apps/mobile/app/(tabs)/search/[jerseyId].tsx, apps/mobile/src/search/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 07 Fremmed trøje
- Søg · Fremmed trøje · Dit bud afventer
- Søg · Fremmed trøje · Ikke åben for bud
- Søg · Fremmed trøje · Rapportér og blokér

## What to build
Facts, owner row and the three bid states, with report and block.

## Acceptance criteria
- [x] A pending bid replaces the bid button.
- [x] A jersey not open for bid has no bid button.
- [x] Report and block ask before acting.

## Built

- Photo with Back, Favorit and More over it and an "1 af 2" count; crest, club, "Hjemme, Haaland 9" and the season; free fact columns; the owner row.
- Dock: message square and "Send bud", the pending bid row in its place, or "Skriv til handle" alone.
- More opens Rapportér and Blokér, and each asks first.
- Replaced and removed: `jersey-detail/jersey-detail-rows.tsx`, `jersey-detail/jersey-photos.tsx` and `inbox/write-to-peer-button.tsx` (outside this write-scope; they served only this screen).

## Open

- No league column: the peer jersey response carries no league.
- Condition shows today's words until ticket 13 gives 1–10.
- The owner has no photo in the response; the avatar shows the initial (48; the board draws 44).
- The "Åben for bud" words under the club are gone, as on the board; the Send bud button says it.
- Copy not drawn: the confirmations, loading, offline and not found.

## Not seen

- No screen was opened in a simulator or on a device: photo paging, the full-screen modal, the toast placement above the dock, dark mode and VoiceOver are unseen. No device flow was run.

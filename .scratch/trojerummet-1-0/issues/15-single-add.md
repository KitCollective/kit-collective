# 15 · Add one jersey

Status: landed on development
Milestone: 3 · Start og tilføj mange
Blocked by: 13
write-scope: apps/mobile/app/(capture)/**, apps/mobile/src/capture/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- Tilføj · Vælg kilde
- Tilføj · Kamera · fotovejledning
- Tilføj · Kamera · adgang slået fra
- Tilføj · Bekræft · Vision læser
- Tilføj · Bekræft · klar til at gemme
- Tilføj · Vælg klub eller landshold
- Tilføj · Vælg sæson
- Tilføj · Detaljer · størrelse og stand
- Tilføj · Gemt
- Tilføj · Offline · fotos gemt

## What to build
Restyle source choice, camera, confirm, pickers, details and saved.

## Acceptance criteria
- [x] Low confidence, Vision off and quota used up have a state (not drawn).
- [x] Camera access denied leads to settings.
- [x] Offline keeps the photos and says so.

## State 2026-11-30

**Built**: source choice, camera, camera off, confirm, Data, club, season, player and badge pickers, Trøjens detaljer, Saved and offline.

**The three criteria**:
- Low confidence: "Vision er ikke sikker" with "Brug forslaget" / "Vælg selv". Off: "Vision er slået fra". Used up: "Vision er brugt op denne måned". After an unreached read filled in by hand: "Du er offline".
- Denied camera: its own screen, "Åbn Indstillinger" and "Vælg fra galleri".
- Offline: a single jersey whose Vision read found no network gets the "n fotos er gemt" screen with "Prøv Vision igen" and "Udfyld selv". A Save without network says "Du er offline. Fotos er gemt på telefonen".

**Choices not drawn or written down, to confirm**:
- One jersey shows a plain plus in the header (add another jersey) instead of the black "1" index circle.
- Badge is a row that opens a picker with "Ingen badge", replacing the switch and chips.
- Trøjens detaljer has size and condition as drawn (they are also on Confirm) and, as drawn, no back button.
- The season picker has decade tabs and no search field. This also changes Nyt ønske, which shares it; the club picker restyle also reaches own jersey and Nyt ønske.
- The catalog-miss note lost its disabled "Opgrader (kommer snart)" button.
- Offline copy and the used-up copy are new.

**Gaps (no data to build them)**: picker and draft carry no mark, so crests are initials; no "Mest brugte" list and no country under a club.

**Outside the write-scope**: components under `apps/mobile/src/components/` were restyled in place (four replaced ones deleted); `scripts/mobile-style-baseline.json` lost seven entries; older source-text tests follow the new markup. One of them now allows the identity read's run key to be released, only by "Prøv Vision igen".

**Seen on the iOS 27 simulator** (before merging `origin/development` with ticket 14; local API, the native binary cached for the same mobile dependencies with this branch's JavaScript swapped in, flows written for this check and not committed): source choice, loading, confirm (Vision found, and empty after "Udfyld selv"), Data, club picker, season picker, details, Saved, camera with one shot, camera off and its way to Settings, the offline screen, the offline Save toast.

**Not seen**: Vision reading, low confidence, Vision off, quota used up, the catalog-miss note, the player and badge pickers, decade tabs (test data has one decade), a Vision retry that succeeds, the camera guide over a real picture, dark mode, large Dynamic Type, Reduce Motion off for sheets, small and large phones, Android, a physical device. The "Du er offline" label and the raised toast were not looked at after their last change. No device flow in `.maestro/regression` was run.

**Seen and not fixed**:
- After Saved, "Tilføj næste trøje" then "Tag billeder" lands on Samling without the camera. Same on the base commit without this ticket.
- Once, picking a photo offline with an unfinished camera session on the device left "Forbereder trøjen …" up. The session was saved; the app did not move on. Not reproduced from a clean start.


# 14 · Welcome and first session

Status: built, not landed
Milestone: 3 · Start og tilføj mange
Blocked by: 06
write-scope: apps/mobile/app/(first-session)/**, apps/mobile/src/first-session/**, apps/mobile/src/ui/**

## Boards (Paper page 20)
- 13 Velkomst
- Første gang · Prøv det · resultat
- Første gang · Kom i gang
- Første gang · Kode
- Første gang · Cookies

## What to build
Restyle the first session. The new welcome (examples and "Brug mit eget foto") replaces the locked first-session welcome (decided by Nicklas, 2026-11-29). The cookie step must make refusing as easy as accepting.

## Acceptance criteria
- [x] One way to start from the welcome.
- [x] Code errors and invalid e-mail have a state (not drawn).
- [x] Own-photo analysis has loading and failure states (not drawn).
- [x] Accept and refuse have equal weight.

## State 2026-11-30

**Built**: the welcome, the try-it result, the Kom i gang sheet, the code step, own-photo analysis (reading and failed) and a new cookie step after sign-in.

**Decided by Nicklas, 2026-11-30**:
- "Kom i gang" on the welcome starts with the own photo and its analysis, with the Kom i gang sheet after. A jersey on the rail opens the try-it result. "Jeg har allerede en konto" opens the sheet.
- The five example photos are AI-generated, show no real club and are bundled, by a dated exception in `docs/design-system.md`. The try-it result names "Eksempel FC" and shows no crest.

**Followed the rule over the boards**:
- Cookies: the board draws "Acceptér alle" dark and "Kun nødvendige" grey. Both are `secondary`, so refusing weighs the same as accepting.
- Door: no Apple button; Apple is not a sign-in provider.
- Code step: digits use the `CodeField` size and the back button is unfilled.

**Choices not drawn or written down, to confirm**:
- "Kom i gang" on the try-it result opens the sheet, as before, not the own photo as on the welcome.
- The seasons and types of the five examples are made up.
- The jersey wall, the copy rising in and the tile travelling to the photo are gone; the scan line and the rows resolving one at a time stay.
- Cookies are asked once per device, after sign-in. Closing the sheet changes nothing and asks again at the next first session.
- The Kom i gang sheet is as tall as its content, as drawn, no longer almost full screen.

**Outside the write-scope**: `.maestro/subflows/sign-in-ui.yaml` answers the new cookie sheet; `scripts/mobile-style-baseline.json` lost two entries; older source-text tests follow the new markup.

**Seen on the iOS 27 simulator**: welcome, try-it result, the source sheet from Kom i gang and the whole `regression/first-session` flow as updated here. Also, before the welcome was rebuilt (against a local API, the native binary cached for the same mobile dependencies with this branch's JavaScript swapped in, flows written for this check and not committed): Kom i gang sheet, invalid e-mail, code step, wrong code, expired code, new code, cookies, "Kun nødvendige" through to Samling, analysis failed, and analysis reading (against a stalled API).

**Not seen or not tried**: the software keyboard on the code step (no screenshot shows it, also after tapping the field; the simulator had been typed into by Maestro first, so check by hand), the scan line moving, Reduce Motion, haptics, dark mode, large Dynamic Type, the sheet opening over analysis or after a social sign-in (the cookie sheet waits for the door sheet to leave on iOS), "Acceptér alle" and "Bekræft mine valg" on device, a failed cookie save, the throttle banner, the other eight regression flows, small and large phones, Android, a physical device.

**Left over**: `AuthThrottleBanner` in `src/auth` has no users now; `jersey-details-screen.tsx` and the photo source sheet are not on the boards and keep the old design.

